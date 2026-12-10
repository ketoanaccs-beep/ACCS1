import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Info,
  Layers,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BulkUnifiedRowInput,
  CreatePortalInput,
  useWorkspace,
} from '../contexts/WorkspaceContext';
import {
  parseBankEntriesFromCell,
  resolveBankStyle,
} from '../data/vietnamBanks';
import { EntityType, MONTHS_LIST, VietnamBank } from '../types/models';

interface BulkImportCompaniesModalProps {
  open: boolean;
  entityScope: EntityType;
  onClose: () => void;
}

interface ParsedUnifiedRow {
  rowNum: number;
  payload: BulkUnifiedRowInput;
  invoiceProviderLabel: string;
  isExistingCompany: boolean;
  errors: string[];
}

interface GuideColumn {
  group: string;
  col: string;
  req: string;
  target: string;
  desc: string;
  example: string;
}

const COLUMN_GUIDE: GuideColumn[] = [
  { group: 'Thông tin chung', col: 'STT', req: 'Tùy chọn', target: 'Danh sách', desc: 'Số thứ tự (để trống hệ thống tự đánh số tăng dần)', example: '1' },
  { group: 'Thông tin chung', col: 'Ma_Cong_Ty', req: 'Bắt buộc', target: 'Danh sách', desc: 'Mã số nội bộ quản lý (VD: DN001, HKD001). Dùng để khớp khi Cập nhật thông minh.', example: 'DN060' },
  { group: 'Thông tin chung', col: 'Ten_Cong_Ty', req: 'Bắt buộc', target: 'Danh sách', desc: 'Tên đầy đủ công ty hoặc hộ kinh doanh', example: 'Công ty TNHH Minh Phát' },
  { group: 'Thông tin chung', col: 'Ma_So_Thue', req: 'Khuyến nghị', target: 'Danh sách + Thẻ 3', desc: 'Mã số thuế 10/13 số (tự làm tên đăng nhập mặc định cho trang Thuế & HĐĐT)', example: '0700881234' },
  { group: 'Thông tin chung', col: 'Loai_Hinh', req: 'Tùy chọn', target: 'Phân hệ', desc: 'Ghi "DN" hoặc "HKD" (mặc định theo phân hệ đang mở)', example: 'DN' },
  { group: 'Thông tin chung', col: 'Nganh_Nghe', req: 'Tùy chọn', target: 'Danh sách', desc: 'Hình thức kinh doanh / ngành nghề chính', example: 'Thương mại VLXD' },
  { group: 'Thông tin chung', col: 'Trang_Thai', req: 'Tùy chọn', target: 'Danh sách', desc: '"Hoạt động", "Tạm dừng", "Ngừng" hoặc "Hết hợp đồng"', example: 'Hoạt động' },
  { group: 'Thông tin chung', col: 'Tam_Dung_Tu', req: 'Tùy chọn', target: 'Danh sách', desc: 'Ngày bắt đầu tạm dừng (YYYY-MM-DD hoặc DD/MM/YYYY)', example: '2026-04-01' },
  { group: 'Thông tin chung', col: 'Tam_Dung_Den', req: 'Tùy chọn', target: 'Danh sách', desc: 'Ngày kết thúc tạm dừng', example: '2026-09-30' },

  { group: 'Thẻ 1: Kê khai', col: 'Ky_Ke_Khai', req: 'Tùy chọn', target: 'Thẻ 1 · Kê khai', desc: 'Ghi "Tháng" hoặc "Quý" (mặc định Quý)', example: 'Tháng' },
  { group: 'Thẻ 1: Kê khai', col: 'NV_Phu_Trach', req: 'Tùy chọn', target: 'Thẻ 1 · Kê khai', desc: 'Tên nhân viên phụ trách (khớp danh sách nhân sự)', example: 'H Vân' },
  { group: 'Thẻ 1: Kê khai', col: 'To_Khai_Them', req: 'Tùy chọn', target: 'Thẻ 1 · Kê khai', desc: 'Các tờ khai bổ sung ngoài GTGT (ngăn cách dấu phẩy): Tài nguyên, TTĐB...', example: 'Tài nguyên, TTĐB' },
  { group: 'Thẻ 1: Kê khai', col: 'Ky_Ke_Khai_Da_Lam', req: 'Tùy chọn', target: 'Thẻ 1 · Kê khai', desc: 'Các kỳ GTGT đã hoàn thành & chấp nhận (VD: T1-T9 hoặc Q1-Q3)', example: 'T1-T9' },

  { group: 'Thẻ 2: Ngân hàng', col: 'Ngan_Hang (hoặc Ten_Ngan_Hang)', req: 'Tùy chọn', target: 'Thẻ 2 · Ngân hàng', desc: 'Nhiều NH cách nhau ";". Tự lọc khoảng trắng & nhận tên gần đúng (Viettinbank → VietinBank, Á Châu → ACB, TP BANK → TPBank, VCB → Vietcombank)', example: 'Vietinbank-102010002442152; Á Châu-66007888' },
  { group: 'Thẻ 2: Ngân hàng', col: 'So_Tai_Khoan', req: 'Tùy chọn', target: 'Thẻ 2 · Ngân hàng', desc: 'Dùng nếu tách riêng cột Tên NH và Số TK (hoặc ghi thẳng "Tên NH - Số TK" trong cột Ngan_Hang)', example: '102010002442152' },
  { group: 'Thẻ 2: Ngân hàng', col: 'NH_Da_Lam_Thang', req: 'Tùy chọn', target: 'Thẻ 2 · Ngân hàng', desc: 'Các tháng ngân hàng đã làm xong (tự đánh dấu cả Khách gửi & Đã nhập PM)', example: 'T1-T9' },
  { group: 'Thẻ 2: Ngân hàng', col: 'Co_Vay', req: 'Tùy chọn', target: 'Thẻ 2 · Ngân hàng', desc: 'Ghi "Có" nếu đơn vị có khoản vay ngân hàng', example: 'Có' },
  { group: 'Thẻ 2: Ngân hàng', col: 'Ho_So_Vay', req: 'Tùy chọn', target: 'Thẻ 2 · Ngân hàng', desc: '"Đủ" hoặc "Thiếu" (chỉ áp dụng khi Có vay = Có)', example: 'Thiếu' },
  { group: 'Thẻ 2: Ngân hàng', col: 'Doi_Chieu_CN', req: 'Tùy chọn', target: 'Thẻ 2 · Ngân hàng', desc: 'Ghi "Đã gửi" nếu đã gửi đối chiếu công nợ cho khách', example: 'Đã gửi' },

  { group: 'Thẻ 3: Trang & HĐ', col: 'MK_Trang_Thue', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Mật khẩu Dịch vụ công Thuế (dichvucong.gdt.gov.vn)', example: 'Accs2026@@' },
  { group: 'Thẻ 3: Trang & HĐ', col: 'MK_HDDT_TCT', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Mật khẩu trang Hóa đơn điện tử TCT (hoadondientu.gdt.gov.vn)', example: 'Sztz1aA@' },
  { group: 'Thẻ 3: Trang & HĐ', col: 'MK_CKS_PIN', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Mã PIN chữ ký số (Token)', example: '12345678' },
  { group: 'Thẻ 3: Trang & HĐ', col: 'Nha_Cung_Cap_HD', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Ghi tên bên HĐĐT (MISA / Meinvoice / Viettel / VNPT / EasyInvoice / BKAV) hoặc dán thẳng link HĐ bán ra', example: 'MISA Meinvoice' },
  { group: 'Thẻ 3: Trang & HĐ', col: 'TK_HDDT', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Tên đăng nhập trang HĐ bán ra (để trống tự lấy MST)', example: '0700881234' },
  { group: 'Thẻ 3: Trang & HĐ', col: 'MK_HDDT', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Mật khẩu trang HĐ bán ra (MISA / Viettel / VNPT...)', example: 'Hanam123@' },
  { group: 'Thẻ 3: Trang & HĐ', col: 'MK_BHXH', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Mật khẩu cổng BHXH điện tử (nếu có)', example: 'Bhxh2026@' },

  { group: 'Thẻ 4: Nhập liệu', col: 'Phan_Mem_KT', req: 'Tùy chọn', target: 'Thẻ 3 + Thẻ 4', desc: 'Phiên bản phần mềm kế toán (ASP, 2023 R23, MISA SME...)', example: 'ASP' },
  { group: 'Thẻ 4: Nhập liệu', col: 'Tep_Du_Lieu', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Tên tệp dữ liệu trên phần mềm kế toán', example: '01_MinhPhat_2026' },
  { group: 'Thẻ 4: Nhập liệu', col: 'TK_PM_KT', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Tài khoản đăng nhập phần mềm kế toán', example: 'Accs' },
  { group: 'Thẻ 4: Nhập liệu', col: 'MK_PM_KT', req: 'Tùy chọn', target: 'Thẻ 3 · Trang truy cập', desc: 'Mật khẩu phần mềm kế toán', example: 'Accs2026' },
  { group: 'Thẻ 4: Nhập liệu', col: 'NV_Nhap_Lieu', req: 'Tùy chọn', target: 'Thẻ 4 · Nhập liệu', desc: 'Nhân viên phụ trách nhập liệu hóa đơn', example: 'Phương' },
  { group: 'Thẻ 4: Nhập liệu', col: 'Nhap_Lieu_Den_Thang', req: 'Tùy chọn', target: 'Thẻ 4 · Nhập liệu', desc: 'Đã nhập liệu xong đến tháng mấy (VD: 8 hoặc T8 → tự tích xong T1→T8)', example: 'T8' },

  { group: 'Thẻ 5 & Cán bộ', col: 'Viec_Can_Lam', req: 'Tùy chọn', target: 'Thẻ 5 · Công việc', desc: 'Công việc tồn đọng cần giao ngay (nhiều việc cách nhau dấu ";")', example: 'Bổ sung khế ước vay MB; Kiểm tra chậm nộp' },
  { group: 'Thẻ 5 & Cán bộ', col: 'Can_Bo_Thue', req: 'Tùy chọn', target: 'Cán bộ quản lý', desc: 'Cán bộ quản lý Thuế. Mẫu: "Tên - SĐT - Zalo"', example: 'Anh Hùng - 0912345678 - Hùng Thuế' },
  { group: 'Thẻ 5 & Cán bộ', col: 'Can_Bo_BHXH', req: 'Tùy chọn', target: 'Cán bộ quản lý', desc: 'Cán bộ / người hướng dẫn BHXH. Mẫu: "Tên - SĐT - Zalo"', example: 'Chị Lan - 0987654321 - Lan BHXH' },
  { group: 'Thông tin chung', col: 'Ghi_Chu', req: 'Tùy chọn', target: 'Danh sách', desc: 'Ghi chú chung của đơn vị', example: 'Chú ý hóa đơn điều chỉnh T4' },
];

const HEADER_DETECT_KEYS = new Set([
  'stt',
  'sothutu',
  'macongty',
  'masocongty',
  'masonoibo',
  'manb',
  'madn',
  'mahkd',
  'tencongty',
  'tendonvi',
  'tendoanhnghiep',
  'tenhokinhdoanh',
  'tenhokd',
  'masothue',
  'mst',
  'kykekhai',
  'nganhang',
  'mktrangthue',
  'nhacungcaphd',
  'phanmemkt',
]);

function normalizeKey(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeTaxNoZero(raw: string): string {
  return String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
}

function stripCompanyPrefixes(raw: string): string {
  return normalizeKey(raw)
    .replace(/^congtytnhhmtv/, '')
    .replace(/^congtytnhh/, '')
    .replace(/^congtycp/, '')
    .replace(/^congtycophan/, '')
    .replace(/^congty/, '')
    .replace(/^ctytnhh/, '')
    .replace(/^ctycp/, '')
    .replace(/^cty/, '')
    .replace(/^hokinhdoanh/, '')
    .replace(/^hkd/, '');
}

function getField(row: Record<string, string>, aliases: string[]): string {
  for (const key of Object.keys(row)) {
    const norm = normalizeKey(key);
    if (aliases.includes(norm)) {
      return String(row[key] ?? '').replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

function parseDateInput(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dm = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dm) {
    return `${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
  }
  return '';
}

/** Smart header-row scanner: scans top rows to locate real header row even if title banner exists */
function sheetToNormalizedObjects(sheet: XLSX.WorkSheet): Record<string, string>[] {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });
  if (!matrix || matrix.length === 0) return [];

  let headerRowIndex = 0;
  let bestScore = -1;
  const maxScan = Math.min(8, matrix.length);

  for (let r = 0; r < maxScan; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    let score = 0;
    row.forEach((cell) => {
      const n = normalizeKey(String(cell ?? ''));
      if (n && HEADER_DETECT_KEYS.has(n)) score += 1;
    });
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = r;
    }
  }

  const headerCells = (matrix[headerRowIndex] || []).map((c, idx) => {
    const val = String(c ?? '').replace(/\s+/g, ' ').trim();
    return val || `COL_${idx}`;
  });

  const objects: Record<string, string>[] = [];
  for (let r = headerRowIndex + 1; r < matrix.length; r++) {
    const row = Array.isArray(matrix[r]) ? matrix[r] : [];
    const obj: Record<string, string> = {};
    let hasValue = false;
    headerCells.forEach((h, cIdx) => {
      const val = String(row[cIdx] ?? '').replace(/\s+/g, ' ').trim();
      if (val !== '') hasValue = true;
      obj[h] = val;
    });
    if (hasValue) objects.push(obj);
  }
  return objects;
}

/** Parse range expressions like "T1-T9", "1-6", "T1, T2, T5" into valid MONTHS_LIST keys */
function parseMonthsExpression(raw: string): string[] {
  const text = raw.trim().toUpperCase();
  if (!text) return [];
  const result = new Set<string>();

  if (text.includes('ĐỦ') || text.includes('DU CA NAM') || text.includes('ALL')) {
    return [...MONTHS_LIST];
  }

  const rangeRegex = /T?(\d{1,2})\s*[-–~>đến]+\s*T?(\d{1,2})/gi;
  let matchedRange = false;
  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(text)) !== null) {
    matchedRange = true;
    const start = Math.max(1, Math.min(12, Number(match[1])));
    const end = Math.max(1, Math.min(12, Number(match[2])));
    for (let m = Math.min(start, end); m <= Math.max(start, end); m++) {
      result.add(`T${m}`);
    }
  }

  if (!matchedRange) {
    const upto = text.match(/(?:DEN|ĐẾN|TOI|TỚI)\s*T?(\d{1,2})/i);
    if (upto) {
      const end = Math.max(1, Math.min(12, Number(upto[1])));
      for (let m = 1; m <= end; m++) result.add(`T${m}`);
    } else {
      const tokens = text.split(/[,;\s]+/).filter(Boolean);
      tokens.forEach((tok) => {
        const m = tok.match(/^T?(\d{1,2})$/i);
        if (m) {
          const num = Number(m[1]);
          if (num >= 1 && num <= 12) result.add(`T${num}`);
        }
      });
    }
  }

  return MONTHS_LIST.filter((m) => result.has(m));
}

function parseTaxPeriods(raw: string): string[] {
  const text = raw.trim().toUpperCase();
  if (!text) return [];
  const out = new Set<string>();

  const qRange = text.match(/Q([1-4])\s*[-–~]+\s*Q([1-4])/i);
  if (qRange) {
    for (let q = Number(qRange[1]); q <= Number(qRange[2]); q++) out.add(`Q${q}`);
  }
  const qTokens = text.match(/Q[1-4]/g);
  if (qTokens) qTokens.forEach((q) => out.add(q));

  const months = parseMonthsExpression(text.replace(/Q[1-4]/g, ''));
  months.forEach((m) => out.add(m));

  return Array.from(out);
}

function parseLastCompletedMonth(raw: string): number {
  const text = raw.trim();
  if (!text) return 0;
  const months = parseMonthsExpression(text);
  if (months.length > 0) {
    const last = months[months.length - 1];
    return Number(last.slice(1)) || 0;
  }
  const single = text.match(/(\d{1,2})/);
  if (single) {
    const n = Number(single[1]);
    if (n >= 1 && n <= 12) return n;
  }
  return 0;
}

function resolveInvoiceProvider(
  rawProviderOrUrl: string,
  taxCode: string
): { label: string; portalName: string; url: string } | null {
  const raw = rawProviderOrUrl.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const isUrl = lower.startsWith('http://') || lower.startsWith('https://') || lower.includes('.vn') || lower.includes('.com');

  if (lower.includes('meinvoice') || lower.includes('misa')) {
    return {
      label: 'MISA Meinvoice',
      portalName: 'MISA Meinvoice (HĐ bán ra)',
      url: isUrl ? raw : 'https://app.meinvoice.vn/v3/account/login',
    };
  }
  if (lower.includes('viettel') || lower.includes('sinvoice') || lower.includes('s-invoice')) {
    return {
      label: 'Viettel S-Invoice',
      portalName: 'Viettel S-Invoice (HĐ bán ra)',
      url: isUrl ? raw : 'https://vinvoice.viettel.vn/auth/login',
    };
  }
  if (lower.includes('vnpt')) {
    const cleanMst = taxCode.replace(/\D/g, '');
    return {
      label: 'VNPT Invoice',
      portalName: 'VNPT Invoice (HĐ bán ra)',
      url: isUrl
        ? raw
        : cleanMst
        ? `https://${cleanMst}-tt78cadmin.vnpt-invoice.com.vn`
        : 'https://vnpt-invoice.com.vn',
    };
  }
  if (lower.includes('easyinvoice') || lower.includes('softdreams') || lower.includes('easy')) {
    const cleanMst = taxCode.replace(/\D/g, '');
    return {
      label: 'EasyInvoice',
      portalName: 'EasyInvoice (HĐ bán ra)',
      url: isUrl
        ? raw
        : cleanMst
        ? `https://${cleanMst}.easyinvoice.com.vn`
        : 'https://easyinvoice.vn',
    };
  }
  if (lower.includes('bkav') || lower.includes('ehoadon')) {
    return {
      label: 'BKAV eHoadon',
      portalName: 'BKAV eHoadon (HĐ bán ra)',
      url: isUrl ? raw : 'https://van.ehoadon.vn',
    };
  }
  if (lower.includes('fpt') || lower.includes('einvoice')) {
    return {
      label: 'FPT eInvoice',
      portalName: 'FPT eInvoice (HĐ bán ra)',
      url: isUrl ? raw : 'https://einvoice.fpt.com.vn',
    };
  }
  if (lower.includes('cyber') || lower.includes('cyberbill')) {
    return {
      label: 'CyberBill',
      portalName: 'CyberBill (HĐ bán ra)',
      url: isUrl ? raw : 'https://app.cyberbill.vn',
    };
  }

  return {
    label: isUrl ? 'HĐĐT tùy chỉnh' : raw,
    portalName: isUrl ? 'Hóa đơn điện tử bán ra' : `${raw} (HĐ bán ra)`,
    url: isUrl ? raw : '',
  };
}

function parseBanksList(
  rawBanks: string,
  doneMonths: string[],
  catalog: VietnamBank[],
  fallbackAccountNo = ''
) {
  const entries = parseBankEntriesFromCell(rawBanks, catalog, fallbackAccountNo);
  return entries.map((entry) => ({
    bankName: entry.bankName,
    accountNumber: entry.accountNumber,
    clientSentMonths: [...doneMonths],
    enteredMonths: [...doneMonths],
    note: [
      doneMonths.length > 0 ? `Nhập sẵn đến ${doneMonths[doneMonths.length - 1]}` : '',
      entry.missingBankName ? 'File Excel thiếu tên NH trước dấu "-"' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  }));
}

function parseContactString(
  raw: string,
  department: 'CAN_BO_THUE' | 'CAN_BO_BHXH'
) {
  const text = raw.trim();
  if (!text) return null;
  const parts = text.split(/[-–|/]+/).map((p) => p.trim()).filter(Boolean);
  let fullName = parts[0] || text;
  let phone = '';
  let zaloName = '';

  parts.slice(1).forEach((p) => {
    const cleanedPhone = p.replace(/[\s.]/g, '');
    if (/^\+?\d{8,13}$/.test(cleanedPhone) && !phone) {
      phone = p;
    } else if (!zaloName) {
      zaloName = p.replace(/^zalo\s*:?\s*/i, '').trim();
    }
  });

  if (!fullName) fullName = department === 'CAN_BO_THUE' ? 'Cán bộ Thuế' : 'Cán bộ BHXH';

  return {
    department,
    roleLabel: department === 'CAN_BO_THUE' ? 'Cán bộ quản lý Thuế' : 'Cán bộ / Hướng dẫn BHXH',
    fullName,
    phone,
    zaloName,
    zaloImageDataUrl: '',
    note: '',
  };
}

export const BulkImportCompaniesModal: React.FC<BulkImportCompaniesModalProps> = ({
  open,
  entityScope,
  onClose,
}) => {
  const { companies, staff, vietnamBanks, bulkImportUnified, showToast } = useWorkspace();

  const [mode, setMode] = useState<'UPLOAD' | 'PASTE'>('UPLOAD');
  const [importMode, setImportMode] = useState<'MERGE' | 'REPLACE'>('MERGE');
  const [replaceScope, setReplaceScope] = useState<'SCOPED' | 'ALL'>('SCOPED');
  const [confirmReplace, setConfirmReplace] = useState(false);

  const [importYear, setImportYear] = useState(2026);
  const [pasteText, setPasteText] = useState('');
  const [rawObjects, setRawObjects] = useState<Record<string, string>[]>([]);
  const [fileName, setFileName] = useState('');
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [workbookCache, setWorkbookCache] = useState<XLSX.WorkBook | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [importing, setImporting] = useState(false);

  const nextStartOrder = useMemo(
    () => (companies.length > 0 ? Math.max(...companies.map((c) => c.orderIndex)) + 1 : 1),
    [companies]
  );

  const existingCompanyLookup = useMemo(() => {
    const byCode = new Map<string, typeof companies[number]>();
    const byTax = new Map<string, typeof companies[number]>();
    const byTaxNoZero = new Map<string, typeof companies[number]>();
    const byCoreName = new Map<string, typeof companies[number]>();
    companies.forEach((c) => {
      if (c.internalCode) byCode.set(c.internalCode.trim().toLowerCase(), c);
      if (c.taxCode) {
        byTax.set(c.taxCode.trim().toLowerCase(), c);
        const nz = normalizeTaxNoZero(c.taxCode);
        if (nz) byTaxNoZero.set(nz, c);
      }
      if (c.name) {
        const core = stripCompanyPrefixes(c.name);
        if (core.length >= 2) byCoreName.set(core, c);
      }
    });
    return { byCode, byTax, byTaxNoZero, byCoreName };
  }, [companies]);

  const parsedRows: ParsedUnifiedRow[] = useMemo(() => {
    const seenCodesInBatch = new Set<string>();

    return rawObjects.map((obj, idx) => {
      const errors: string[] = [];

      const orderStr = getField(obj, ['stt', 'sothutu', 'order', 'orderindex']);
      const code = getField(obj, [
        'macongty',
        'masocongty',
        'masonoibo',
        'manoibo',
        'madn',
        'ma',
        'internalcode',
        'mahkd',
      ]);
      const name = getField(obj, [
        'tencongty',
        'ten',
        'tendonvi',
        'tendoanhnghiep',
        'tenhokinhdoanh',
        'tenhokd',
        'tencongtyhokd',
        'name',
      ]);
      const taxCode = getField(obj, ['masothue', 'mst', 'taxcode']);
      const entityRaw = normalizeKey(getField(obj, ['loaihinh', 'loai', 'entitytype', 'phanhe']));
      const businessType = getField(obj, [
        'nganhnghe',
        'hinhthuckd',
        'hinhthuckinhdoanh',
        'nganhnghechinh',
        'businesstype',
      ]);
      const freqRaw = normalizeKey(getField(obj, ['kykekhai', 'kekhai', 'filingfrequency']));
      const staffRaw = getField(obj, [
        'nvphutrach',
        'nguoilam',
        'nhanvien',
        'phutrach',
        'nvkhai',
        'nguoiphutrach',
        'assignedstaffname',
      ]);
      const statusRaw = normalizeKey(getField(obj, ['trangthai', 'status', 'tinhtrang']));
      const pauseFrom = parseDateInput(getField(obj, ['tamdungtu', 'tungay', 'pausefrom']));
      const pauseTo = parseDateInput(getField(obj, ['tamdungden', 'denngay', 'pauseto']));
      const hasLoanRaw = normalizeKey(getField(obj, ['covay', 'vay', 'hasloan']));
      const loanDocRaw = normalizeKey(getField(obj, ['hosovay', 'loandocstatus']));
      const debtRaw = normalizeKey(getField(obj, ['doichieucn', 'doichieucongno', 'debtreconciliationsent']));
      const notes = getField(obj, ['ghichu', 'notes', 'note']);

      const extraTaxRaw = getField(obj, ['tokhaithem', 'tokhaibosung', 'loaitokhai']);
      const completedTaxRaw = getField(obj, [
        'kykekhaidalam',
        'kykekhaidalan',
        'kekhaidalam',
        'tokhaidalam',
      ]);

      const banksRaw = getField(obj, [
        'nganhang',
        'tennganhang',
        'taikhoannganhang',
        'tknganhang',
        'banks',
        'bank',
      ]);
      const bankAccountNoSingle = getField(obj, ['sotaikhoan', 'sotk', 'stk']);
      const bankDoneMonthsRaw = getField(obj, [
        'nhdalamthang',
        'nganhangdalam',
        'thangnhdalam',
        'saokedalam',
      ]);

      const mkTrangThue = getField(obj, ['mktrangthue', 'matkhauthue', 'mkthue', 'mkdvc', 'dichvucongthue']);
      const tkTrangThue = getField(obj, ['tktrangthue', 'taikhoanthue', 'tkthue']);
      const mkHddtTct = getField(obj, ['mkhddttct', 'mkhoadondientu', 'mktct', 'hoadondientutct']);
      const mkCksPin = getField(obj, ['mkckspin', 'pin', 'mapin', 'ckspin', 'mkcks']);
      const invoiceProviderRaw = getField(obj, [
        'nhacungcaphd',
        'nhacungcaphddt',
        'linkhddt',
        'benhoadon',
        'hoadonbanra',
        'tranghoadon',
        'hddt',
      ]);
      const tkHddt = getField(obj, ['tkhddt', 'tendangnhaphddt', 'taikhoanhddt', 'tkhdbanra']);
      const mkHddt = getField(obj, ['mkhddt', 'matkhauhddt', 'mkhdbanra', 'mkhoadon']);
      const mkBhxh = getField(obj, ['mkbhxh', 'matkhaubhxh', 'bhxh']);
      const contactEmail = getField(obj, ['email', 'lienhe', 'sodienthoai', 'sdt']);

      const phanMemKt = getField(obj, ['phanmemkt', 'phanmem', 'duongdan', 'softwaremode', 'pmkt']);
      const tepDuLieu = getField(obj, ['tepdulieu', 'tentepdulieu', 'datafilename']);
      const tkPmKt = getField(obj, ['tkpmkt', 'tkphanmem', 'tendangnhappm']);
      const mkPmKt = getField(obj, ['mkpmkt', 'mkphanmem', 'matkhaupm']);
      const nvNhapLieu = getField(obj, ['nvnhaplieu', 'nguoinhaplieu', 'nhaplieu']);
      const nhapLieuDenThangRaw = getField(obj, ['nhaplieudenthang', 'tiendonhaplieu', 'thangnhaplieu', 'danhapden']);

      const viecCanLamRaw = getField(obj, ['vieccanlam', 'congviec', 'congviechangngay', 'viec']);
      const canBoThueRaw = getField(obj, ['canbothue', 'cbthue', 'chuyenquanthue']);
      const canBoBhxhRaw = getField(obj, ['canbobhxh', 'cbbhxh', 'huongdanbhxh']);

      let entityType: EntityType = entityScope;
      if (entityRaw.includes('hkd') || entityRaw.includes('ho')) entityType = 'HO_KINH_DOANH';
      else if (entityRaw.includes('dn') || entityRaw.includes('doanhnghiep') || entityRaw.includes('congty'))
        entityType = 'DOANH_NGHIEP';

      const filingFrequency = freqRaw.includes('thang') || freqRaw === 'm' ? 'THANG' : 'QUY';

      let status: BulkUnifiedRowInput['company']['status'] = 'DANG_HOAT_DONG';
      if (statusRaw.includes('hethopdong') || statusRaw.includes('hethd')) status = 'HET_HOP_DONG';
      else if (statusRaw.includes('tamdung')) status = 'TAM_DUNG';
      else if (statusRaw.includes('ngung') || statusRaw.includes('dong')) status = 'NGUNG_HOAT_DONG';

      const hasLoan =
        hasLoanRaw === 'co' ||
        hasLoanRaw === 'yes' ||
        hasLoanRaw === 'true' ||
        hasLoanRaw === '1' ||
        hasLoanRaw === 'x' ||
        hasLoanRaw.includes('vay');

      let loanDocStatus: BulkUnifiedRowInput['company']['loanDocStatus'] = 'KHONG_VAY';
      if (hasLoan) {
        loanDocStatus = loanDocRaw.includes('du') ? 'DU_HO_SO' : 'THIEU_HO_SO';
      }

      const debtReconciliationSent =
        debtRaw === 'co' ||
        debtRaw.includes('dagui') ||
        debtRaw === 'yes' ||
        debtRaw === 'true' ||
        debtRaw === '1' ||
        debtRaw === 'x';

      let matchedStaffId = '';
      let matchedStaffUid = '';
      let matchedStaffName = staffRaw;
      if (staffRaw) {
        const normStaff = normalizeKey(staffRaw);
        const found = staff.find(
          (s) => normalizeKey(s.shortName) === normStaff || normalizeKey(s.displayName) === normStaff
        );
        if (found) {
          matchedStaffId = found.id;
          matchedStaffUid = found.linkedUid || '';
          matchedStaffName = found.shortName;
        }
      }

      const matchedExisting =
        (code ? existingCompanyLookup.byCode.get(code.toLowerCase()) : undefined) ||
        (taxCode ? existingCompanyLookup.byTax.get(taxCode.toLowerCase()) : undefined) ||
        (taxCode ? existingCompanyLookup.byTaxNoZero.get(normalizeTaxNoZero(taxCode)) : undefined) ||
        (name ? existingCompanyLookup.byCoreName.get(stripCompanyPrefixes(name)) : undefined);

      const finalCode =
        code ||
        (importMode === 'MERGE' && matchedExisting?.internalCode) ||
        `${entityType === 'HO_KINH_DOANH' ? 'HKD' : 'DN'}${String(nextStartOrder + idx).padStart(3, '0')}`;

      const isExistingCompany = Boolean(matchedExisting);

      if (!name && !isExistingCompany) errors.push('Thiếu Tên công ty / Hộ KD');
      if (seenCodesInBatch.has(finalCode.toLowerCase())) {
        errors.push(`Trùng mã "${finalCode}" trong file nhập`);
      }
      seenCodesInBatch.add(finalCode.toLowerCase());

      const doneBankMonths = parseMonthsExpression(bankDoneMonthsRaw);
      const banks = parseBanksList(banksRaw, doneBankMonths, vietnamBanks, bankAccountNoSingle);

      const portals: Omit<CreatePortalInput, 'companyId'>[] = [];
      if (mkTrangThue || tkTrangThue) {
        portals.push({
          category: 'THUE_DVC',
          portalName: 'Dịch vụ công Thuế Nhà Nước',
          url: 'https://dichvucong.gdt.gov.vn/tthc/homelogin',
          username: tkTrangThue || taxCode || '',
          password: mkTrangThue,
          pinCode: mkCksPin,
          softwareVersion: '',
          dataFileName: '',
          contactInfo: contactEmail,
          note: '',
        });
      }
      if (mkHddtTct) {
        portals.push({
          category: 'HDDT_TCT',
          portalName: 'Hóa đơn điện tử TCT',
          url: 'https://hoadondientu.gdt.gov.vn',
          username: taxCode || '',
          password: mkHddtTct,
          pinCode: mkCksPin,
          softwareVersion: '',
          dataFileName: '',
          contactInfo: '',
          note: '',
        });
      }
      const resolvedInv = resolveInvoiceProvider(invoiceProviderRaw, taxCode);
      if (resolvedInv || mkHddt || tkHddt) {
        portals.push({
          category: 'HD_BAN_RA',
          portalName: resolvedInv?.portalName || 'Hóa đơn điện tử bán ra',
          url: resolvedInv?.url || '',
          username: tkHddt || taxCode || '',
          password: mkHddt,
          pinCode: mkCksPin,
          softwareVersion: '',
          dataFileName: '',
          contactInfo: contactEmail,
          note: resolvedInv ? `Nhà cung cấp: ${resolvedInv.label}` : '',
        });
      }
      if (phanMemKt && (tkPmKt || mkPmKt || tepDuLieu)) {
        portals.push({
          category: 'PHAN_MEM_KT',
          portalName: `Phần mềm KT (${phanMemKt})`,
          url: phanMemKt.toUpperCase().includes('ASP') ? 'https://asp.misa.vn' : '',
          username: tkPmKt,
          password: mkPmKt,
          pinCode: '',
          softwareVersion: phanMemKt,
          dataFileName: tepDuLieu,
          contactInfo: '',
          note: '',
        });
      }
      if (mkBhxh) {
        portals.push({
          category: 'BHXH',
          portalName: 'Cổng BHXH Điện tử',
          url: 'https://dichvucong.baohiemxahoi.gov.vn',
          username: taxCode || '',
          password: mkBhxh,
          pinCode: mkCksPin,
          softwareVersion: '',
          dataFileName: '',
          contactInfo: '',
          note: '',
        });
      }

      const lastCompletedMonth = parseLastCompletedMonth(nhapLieuDenThangRaw);
      const dataEntry =
        phanMemKt || nvNhapLieu || lastCompletedMonth > 0
          ? {
              year: importYear,
              softwareMode: phanMemKt || '2023 R23',
              assignedStaffName: nvNhapLieu || matchedStaffName || '',
              lastCompletedMonth,
              generalNote: lastCompletedMonth > 0 ? `Nhập hàng loạt: đã nhập xong đến T${lastCompletedMonth}` : '',
            }
          : undefined;

      const tasks = viecCanLamRaw
        .split(/[;\n]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((title) => ({
          title,
          assignedToStaffId: matchedStaffId,
          assignedToUid: matchedStaffUid,
          assignedToName: matchedStaffName || 'Chưa phân công',
        }));

      const contacts: BulkUnifiedRowInput['contacts'] = [];
      const taxCt = parseContactString(canBoThueRaw, 'CAN_BO_THUE');
      if (taxCt) contacts.push(taxCt);
      const bhxhCt = parseContactString(canBoBhxhRaw, 'CAN_BO_BHXH');
      if (bhxhCt) contacts.push(bhxhCt);

      const extraTaxCodes = extraTaxRaw
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const completedTaxPeriods = parseTaxPeriods(completedTaxRaw);

      return {
        rowNum: idx + 1,
        invoiceProviderLabel: resolvedInv?.label || '',
        isExistingCompany,
        errors,
        payload: {
          company: {
            orderIndex: Number(orderStr) || nextStartOrder + idx,
            internalCode: finalCode,
            name,
            taxCode,
            entityType,
            businessType,
            filingFrequency,
            assignedStaffId: matchedStaffId,
            assignedStaffName: matchedStaffName,
            status,
            pauseFrom,
            pauseTo,
            hasLoan,
            loanDocStatus,
            loanNote: '',
            debtReconciliationSent,
            debtNote: '',
            bankReviewNote: '',
            notes,
          },
          extraTaxCodes,
          completedTaxPeriods,
          banks,
          portals,
          dataEntry,
          tasks,
          contacts,
        },
      };
    });
  }, [rawObjects, entityScope, staff, vietnamBanks, nextStartOrder, existingCompanyLookup, importMode, importYear]);

  const validRows = useMemo(() => parsedRows.filter((r) => r.errors.length === 0), [parsedRows]);

  const distributionTotals = useMemo(() => {
    let newCount = 0;
    let updateCount = 0;
    let banks = 0;
    let portals = 0;
    let entries = 0;
    let filings = 0;
    let tasks = 0;
    let contacts = 0;
    validRows.forEach((r) => {
      if (r.isExistingCompany && importMode === 'MERGE') updateCount++;
      else newCount++;
      banks += r.payload.banks.length;
      portals += r.payload.portals.length;
      if (r.payload.dataEntry) entries += 1;
      filings += r.payload.completedTaxPeriods.length;
      tasks += r.payload.tasks.length;
      contacts += r.payload.contacts.length;
    });
    return { newCount, updateCount, banks, portals, entries, filings, tasks, contacts };
  }, [validRows, importMode]);

  if (!open) return null;

  const scopeLabel = entityScope === 'HO_KINH_DOANH' ? 'Hộ kinh doanh' : 'Doanh nghiệp';

  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const isHkd = entityScope === 'HO_KINH_DOANH';
    const sampleData = [
      {
        STT: 1,
        Ma_Cong_Ty: isHkd ? 'HKD010' : 'DN060',
        Ten_Cong_Ty: isHkd ? 'Hộ kinh doanh Nguyễn Văn A' : 'Công ty TNHH Thương Mại Minh Phát',
        Ma_So_Thue: '0700881234',
        Loai_Hinh: isHkd ? 'HKD' : 'DN',
        Nganh_Nghe: isHkd ? 'Bán lẻ tạp hóa' : 'Thương mại VLXD',
        Ky_Ke_Khai: isHkd ? 'Quý' : 'Tháng',
        NV_Phu_Trach: staff[0]?.shortName || 'H Vân',
        To_Khai_Them: isHkd ? '' : 'Tài nguyên',
        Ky_Ke_Khai_Da_Lam: isHkd ? 'Q1-Q3' : 'T1-T9',
        Ngan_Hang: 'Vietinbank - 102010002442152; MB - 7701100003833',
        NH_Da_Lam_Thang: 'T1-T9',
        Co_Vay: isHkd ? 'Không' : 'Có',
        Ho_So_Vay: isHkd ? '' : 'Thiếu',
        Doi_Chieu_CN: 'Đã gửi',
        MK_Trang_Thue: 'Accs2026@@',
        MK_HDDT_TCT: 'Sztz1aA@',
        MK_CKS_PIN: '12345678',
        Nha_Cung_Cap_HD: 'MISA Meinvoice',
        TK_HDDT: '0700881234',
        MK_HDDT: 'Hanam123@',
        MK_BHXH: 'Bhxh2026@',
        Phan_Mem_KT: 'ASP',
        Tep_Du_Lieu: '60_MinhPhat_2026',
        TK_PM_KT: 'Accs',
        MK_PM_KT: 'Accs2026',
        NV_Nhap_Lieu: 'Phương',
        Nhap_Lieu_Den_Thang: 'T9',
        Viec_Can_Lam: isHkd ? 'Kiểm tra bảng kê Q3' : 'Bổ sung khế ước vay MB; Đối chiếu công nợ T9',
        Can_Bo_Thue: 'Anh Hùng - 0912345678 - Hùng Thuế',
        Can_Bo_BHXH: 'Chị Lan - 0987654321 - Lan BHXH',
        Trang_Thai: 'Hoạt động',
        Tam_Dung_Tu: '',
        Tam_Dung_Den: '',
        Ghi_Chu: '',
      },
      {
        STT: 2,
        Ma_Cong_Ty: isHkd ? 'HKD011' : 'DN061',
        Ten_Cong_Ty: isHkd ? 'Hộ kinh doanh Vật Tư Bình An' : 'Công ty CP Xây Dựng Hoàng Long',
        Ma_So_Thue: '0700885678',
        Loai_Hinh: isHkd ? 'HKD' : 'DN',
        Nganh_Nghe: isHkd ? 'Điện nước gia dụng' : 'Xây lắp công trình',
        Ky_Ke_Khai: 'Quý',
        NV_Phu_Trach: staff[1]?.shortName || 'C Thúy',
        To_Khai_Them: '',
        Ky_Ke_Khai_Da_Lam: 'Q1-Q2',
        Ngan_Hang: 'BIDV - 48210000281677',
        NH_Da_Lam_Thang: 'T1-T6',
        Co_Vay: 'Không',
        Ho_So_Vay: '',
        Doi_Chieu_CN: 'Chưa gửi',
        MK_Trang_Thue: 'Hanam123@',
        MK_HDDT_TCT: 'GNmL1aA@',
        MK_CKS_PIN: '12345678',
        Nha_Cung_Cap_HD: 'VNPT Invoice',
        TK_HDDT: '0700885678_admin',
        MK_HDDT: 'HoangLong@26',
        MK_BHXH: '',
        Phan_Mem_KT: '2023 R23',
        Tep_Du_Lieu: '61_HoangLong_2026',
        TK_PM_KT: 'Accs',
        MK_PM_KT: 'Accs2026',
        NV_Nhap_Lieu: 'H Vân',
        Nhap_Lieu_Den_Thang: 'T6',
        Viec_Can_Lam: '',
        Can_Bo_Thue: 'Chị Mai - 0904111222 - Mai Thuế',
        Can_Bo_BHXH: '',
        Trang_Thai: 'Hoạt động',
        Tam_Dung_Tu: '',
        Tam_Dung_Den: '',
        Ghi_Chu: '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    ws['!cols'] = Object.keys(sampleData[0]).map((k) => ({
      wch: k === 'Ten_Cong_Ty' || k === 'Ngan_Hang' || k === 'Viec_Can_Lam' ? 34 : 18,
    }));
    XLSX.utils.book_append_sheet(wb, ws, isHkd ? 'Mau_HoKD_TongHop' : 'Mau_DN_TongHop');

    const guideSheet = XLSX.utils.json_to_sheet(
      COLUMN_GUIDE.map((g) => ({
        'Phân bổ về thẻ': g.target,
        'Tên cột (Excel)': g.col,
        'Bắt buộc': g.req,
        'Hướng dẫn điền': g.desc,
        'Ví dụ mẫu': g.example,
      }))
    );
    guideSheet['!cols'] = [{ wch: 22 }, { wch: 22 }, { wch: 12 }, { wch: 56 }, { wch: 34 }];
    XLSX.utils.book_append_sheet(wb, guideSheet, 'HuongDanDienCot');

    XLSX.writeFile(
      wb,
      isHkd ? 'Mau_Nhap_TongHop_5The_HoKD.xlsx' : 'Mau_Nhap_TongHop_5The_DoanhNghiep.xlsx'
    );
    showToast('Đã tải file Excel mẫu tổng hợp 5 thẻ kèm hướng dẫn chi tiết');
  };

  const loadSheetFromWorkbook = (wb: XLSX.WorkBook, sheetName: string) => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    const normalized = sheetToNormalizedObjects(sheet);
    setSelectedSheet(sheetName);
    setRawObjects(normalized);
    if (normalized.length === 0) {
      setParseError(`Sheet "${sheetName}" không có dòng dữ liệu hợp lệ.`);
    } else {
      setParseError(null);
    }
  };

  const handleFileUpload = async (file: File) => {
    try {
      setParseError(null);
      setFileName(file.name);
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: 'array' });
      const names = wb.SheetNames || [];
      setWorkbookCache(wb);
      setSheetNames(names);

      const defaultSheet =
        names.find((n) => !normalizeKey(n).includes('huongdan')) || names[0] || '';
      if (defaultSheet) {
        loadSheetFromWorkbook(wb, defaultSheet);
      } else {
        setRawObjects([]);
        setParseError('File Excel không có trang tính nào.');
      }
    } catch {
      setParseError('Không thể đọc file Excel/CSV. Vui lòng kiểm tra lại định dạng tệp.');
      showToast('Không thể đọc file Excel/CSV.');
    }
  };

  const handleParsePaste = (text: string) => {
    setParseError(null);
    setPasteText(text);
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      setRawObjects([]);
      return;
    }

    const splitLine = (line: string) =>
      line.includes('\t') ? line.split('\t').map((s) => s.trim()) : line.split(',').map((s) => s.trim());

    const firstCols = splitLine(lines[0]);
    const hasHeaderRow = firstCols.some((c) => HEADER_DETECT_KEYS.has(normalizeKey(c)));

    const defaultHeaders = [
      'STT',
      'Ma_Cong_Ty',
      'Ten_Cong_Ty',
      'Ma_So_Thue',
      'MK_Trang_Thue',
      'MK_HDDT_TCT',
      'Nha_Cung_Cap_HD',
      'TK_HDDT',
      'MK_HDDT',
      'Ngan_Hang',
      'NH_Da_Lam_Thang',
      'Phan_Mem_KT',
      'Nhap_Lieu_Den_Thang',
    ];

    const headers = hasHeaderRow ? firstCols : defaultHeaders;
    const dataLines = hasHeaderRow ? lines.slice(1) : lines;

    const objs = dataLines.map((line) => {
      const cells = splitLine(line);
      const rowObj: Record<string, string> = {};
      headers.forEach((h, i) => {
        rowObj[h] = cells[i] ?? '';
      });
      return rowObj;
    });
    setRawObjects(objs);
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    if (importMode === 'REPLACE' && !confirmReplace) return;
    setImporting(true);
    try {
      await bulkImportUnified(
        validRows.map((r) => r.payload),
        importYear,
        {
          importMode,
          replaceEntityType: importMode === 'REPLACE' && replaceScope === 'SCOPED' ? entityScope : undefined,
        }
      );
      setRawObjects([]);
      setPasteText('');
      setFileName('');
      setWorkbookCache(null);
      setSheetNames([]);
      setConfirmReplace(false);
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/45" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Cổng Nhập Liệu Excel — {scopeLabel} (2 Chế Độ & Tự Phân Bổ 5 Thẻ)
            </h3>
            <p className="text-sm text-slate-600 mt-0.5">
              Tự nhận diện tiêu đề ở bất kỳ dòng đầu nào — hỗ trợ cả file mẫu hệ thống, file đã xuất từ AccWork và bảng Google Sheets.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <select
              value={importYear}
              onChange={(e) => setImportYear(Number(e.target.value))}
              className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
              title="Năm dữ liệu áp dụng cho Kê khai, Ngân hàng, Nhập liệu"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Tải file Excel mẫu (.xlsx)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
          {/* 2 Import Mode Selector Cards */}
          <div className="space-y-2">
            <div className="font-bold text-slate-900">Chọn chế độ xử lý dữ liệu khi nhập:</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setImportMode('MERGE');
                  setConfirmReplace(false);
                }}
                className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                  importMode === 'MERGE'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-base text-slate-900">
                  <RefreshCw className={`w-4 h-4 ${importMode === 'MERGE' ? 'text-blue-700' : 'text-slate-400'}`} />
                  1. Cập nhật thông minh (Chỉ lấy cái mới / khác)
                </div>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Đối chiếu theo <strong>Mã công ty / MST</strong>. Chỉ bổ sung những trường còn thiếu hoặc có thay đổi từ file mới; giữ nguyên dữ liệu cũ không có trong file.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setImportMode('REPLACE')}
                className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                  importMode === 'REPLACE'
                    ? 'border-rose-600 bg-rose-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-base text-slate-900">
                  <Trash2 className={`w-4 h-4 ${importMode === 'REPLACE' ? 'text-rose-700' : 'text-slate-400'}`} />
                  2. Nhập mới hoàn toàn (Xóa bỏ dữ liệu cũ)
                </div>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Xóa sạch toàn bộ dữ liệu hiện có của phân hệ đã chọn (hoặc toàn hệ thống) trước khi nạp mới hoàn toàn từ file Excel này.
                </p>
              </button>
            </div>

            {importMode === 'REPLACE' && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <span className="font-bold text-rose-900">Phạm vi xóa dữ liệu cũ:</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-rose-900">
                    <input
                      type="radio"
                      checked={replaceScope === 'SCOPED'}
                      onChange={() => setReplaceScope('SCOPED')}
                    />
                    <span>Chỉ xóa phân hệ <strong>{scopeLabel}</strong></span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-rose-900">
                    <input
                      type="radio"
                      checked={replaceScope === 'ALL'}
                      onChange={() => setReplaceScope('ALL')}
                    />
                    <span>Xóa toàn bộ cả Doanh nghiệp &amp; Hộ kinh doanh</span>
                  </label>
                </div>
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-rose-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmReplace}
                    onChange={(e) => setConfirmReplace(e.target.checked)}
                    className="w-4 h-4 rounded border-rose-400"
                  />
                  <span>Tôi xác nhận muốn xóa dữ liệu cũ và thay thế hoàn toàn bằng file Excel này.</span>
                </label>
              </div>
            )}
          </div>

          {/* Collapsible Column Filling Guide */}
          <div className="border border-blue-200 bg-blue-50/40 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-left font-bold text-blue-900 hover:bg-blue-50/80 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-600" />
                Hướng dẫn các cột Excel &amp; Cơ chế phân bổ 5 thẻ ({COLUMN_GUIDE.length} cột)
              </span>
              <span className="text-xs font-semibold text-blue-700 shrink-0">
                {showGuide ? 'Thu gọn ▲' : 'Xem hướng dẫn ▼'}
              </span>
            </button>
            {showGuide && (
              <div className="border-t border-blue-200/70 bg-white">
                <div className="p-3 bg-emerald-50/70 border-b border-emerald-200 text-xs text-emerald-950 space-y-1">
                  <div className="font-bold text-emerald-900">
                    Quy tắc nhận diện Ngân hàng thông minh &amp; chống lỗi khoảng trắng:
                  </div>
                  <div>
                    • Cột <code>Ngan_Hang</code> hỗ trợ viết liền hoặc có dấu cách: <code>Vietinbank-102010002442152</code>, <code>Viettinbank -116002641114</code>, <code>TP BANK -2068197401</code>, <code>Á Châu-66007888</code> (tự nhận là <strong>VietinBank</strong>, <strong>TPBank</strong>, <strong>ACB</strong>). Nhiều ngân hàng ngăn cách bởi dấu chấm phẩy <code>;</code>.
                  </div>
                  <div>
                    • Hoặc có thể dùng 2 cột riêng: <code>Ten_Ngan_Hang</code> + <code>So_Tai_Khoan</code>. Khoảng trắng thừa ở đầu/cuối tên hay tiêu đề đều được tự động lọc sạch.
                  </div>
                </div>
                <div className="overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 font-bold w-32">Tự phân bổ về</th>
                        <th className="px-3 py-2 font-bold w-36">Tên cột (Excel)</th>
                        <th className="px-3 py-2 font-bold w-20">Mức độ</th>
                        <th className="px-3 py-2 font-bold">Quy cách điền dữ liệu</th>
                        <th className="px-3 py-2 font-bold w-44">Ví dụ mẫu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {COLUMN_GUIDE.map((g) => (
                        <tr key={g.col}>
                          <td className="px-3 py-1.5 font-semibold text-blue-700 whitespace-nowrap">
                            {g.target}
                          </td>
                          <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                            {g.col}
                          </td>
                          <td className="px-3 py-1.5">
                            <span
                              className={
                                g.req === 'Bắt buộc'
                                  ? 'text-red-600 font-semibold'
                                  : 'text-slate-500'
                              }
                            >
                              {g.req}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-slate-700">{g.desc}</td>
                          <td className="px-3 py-1.5 font-mono text-slate-600">{g.example}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Input Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('UPLOAD')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'UPLOAD' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                Tải file Excel / CSV
              </button>
              <button
                type="button"
                onClick={() => setMode('PASTE')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'PASTE' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <ClipboardPaste className="w-4 h-4" />
                Dán trực tiếp từ Google Sheets / Excel
              </button>
            </div>

            <div className="flex items-center gap-3">
              {sheetNames.length > 1 && workbookCache && (
                <div className="flex items-center gap-1.5 text-sm">
                  <span className="text-slate-600">Sheet:</span>
                  <select
                    value={selectedSheet}
                    onChange={(e) => loadSheetFromWorkbook(workbookCache, e.target.value)}
                    className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    {sheetNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {rawObjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRawObjects([]);
                    setPasteText('');
                    setFileName('');
                    setSheetNames([]);
                    setWorkbookCache(null);
                    setParseError(null);
                  }}
                  className="text-sm text-slate-500 hover:text-red-600 font-semibold cursor-pointer"
                >
                  Xóa bản xem trước
                </button>
              )}
            </div>
          </div>

          {parseError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Input Zone */}
          {mode === 'UPLOAD' ? (
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-7 bg-slate-50/70 cursor-pointer transition-colors">
              <Upload className="w-7 h-7 text-blue-600 mb-2" />
              <div className="text-base font-bold text-slate-800">
                {fileName ? `Đã chọn: ${fileName}` : 'Nhấn để chọn file Excel (.xlsx, .xls) hoặc .csv'}
              </div>
              <p className="text-sm text-slate-600 mt-1 text-center">
                Hỗ trợ đọc cả file có dòng tiêu đề lớn phía trên và tự động bỏ qua sheet hướng dẫn.
              </p>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileUpload(f);
                  e.target.value = '';
                }}
              />
            </label>
          ) : (
            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-700">
                Chọn vùng bảng trên Google Sheets / Excel (nên kèm dòng tiêu đề), nhấn Ctrl+C rồi dán Ctrl+V vào ô dưới:
              </label>
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => handleParsePaste(e.target.value)}
                placeholder={`Ma_Cong_Ty\tTen_Cong_Ty\tMa_So_Thue\tMK_Trang_Thue\tNha_Cung_Cap_HD\tMK_HDDT\tNgan_Hang\tNH_Da_Lam_Thang\tPhan_Mem_KT\tNhap_Lieu_Den_Thang\nDN060\tCông ty TNHH Minh Phát\t0700881234\tAccs2026@@\tMISA Meinvoice\tHanam123@\tVietinbank - 102010002442152\tT1-T9\tASP\tT9`}
                className="w-full p-3 border border-slate-300 rounded-lg font-mono text-xs focus:outline-none focus:border-blue-600"
              />
            </div>
          )}

          {/* Auto-Distribution Summary & Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                    <Layers className="w-4 h-4 text-blue-600" />
                    Dự kiến tự phân bổ vào 5 thẻ nghiệp vụ (Năm {importYear}):
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                      <CheckCircle2 className="w-4 h-4" />
                      Thêm mới: {distributionTotals.newCount}
                    </span>
                    {importMode === 'MERGE' && distributionTotals.updateCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-blue-700 font-bold">
                        Cập nhật khác biệt: {distributionTotals.updateCount}
                      </span>
                    )}
                    {parsedRows.length - validRows.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-red-600 font-bold">
                        <AlertCircle className="w-4 h-4" />
                        Lỗi: {parsedRows.length - validRows.length}
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs tabular-nums">
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <div className="text-slate-500">1. Kê khai</div>
                    <div className="font-bold text-slate-900">{distributionTotals.filings} kỳ đã làm</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <div className="text-slate-500">2. Ngân hàng</div>
                    <div className="font-bold text-emerald-700">{distributionTotals.banks} tài khoản</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <div className="text-slate-500">3. Trang & HĐ</div>
                    <div className="font-bold text-blue-700">{distributionTotals.portals} link TK/MK</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <div className="text-slate-500">4. Nhập liệu</div>
                    <div className="font-bold text-slate-900">{distributionTotals.entries} đơn vị</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <div className="text-slate-500">5. Công việc</div>
                    <div className="font-bold text-amber-700">{distributionTotals.tasks} đầu việc</div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <div className="text-slate-500">Cán bộ QL</div>
                    <div className="font-bold text-slate-900">{distributionTotals.contacts} liên hệ</div>
                  </div>
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-2.5 py-2 font-bold w-20">Mã CT</th>
                      <th className="px-2.5 py-2 font-bold min-w-[170px]">Đơn vị & MST</th>
                      <th className="px-2.5 py-2 font-bold">Thẻ 1 · Kê khai</th>
                      <th className="px-2.5 py-2 font-bold">Thẻ 2 · Ngân hàng</th>
                      <th className="px-2.5 py-2 font-bold">Thẻ 3 · HĐĐT & MK</th>
                      <th className="px-2.5 py-2 font-bold">Thẻ 4 · Nhập liệu</th>
                      <th className="px-2.5 py-2 font-bold">Xử lý</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((r) => {
                      const p = r.payload;
                      const firstBankMonths = p.banks[0]?.enteredMonths || [];
                      return (
                        <tr
                          key={r.rowNum}
                          className={
                            r.errors.length > 0
                              ? 'bg-red-50/70'
                              : r.isExistingCompany && importMode === 'MERGE'
                              ? 'bg-blue-50/40'
                              : 'bg-white'
                          }
                        >
                          <td className="px-2.5 py-2 font-bold text-slate-900 tabular-nums">
                            {p.company.internalCode}
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="font-bold text-slate-900">{p.company.name || '—'}</div>
                            <div className="text-slate-500 tabular-nums">
                              {p.company.taxCode || 'Chưa có MST'} · {p.company.entityType === 'HO_KINH_DOANH' ? 'Hộ KD' : 'DN'}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-slate-700">
                            <div>{p.company.filingFrequency === 'THANG' ? 'Tháng' : 'Quý'}</div>
                            {p.completedTaxPeriods.length > 0 && (
                              <div className="text-emerald-700 font-semibold">
                                Đã làm: {p.completedTaxPeriods[0]}
                                {p.completedTaxPeriods.length > 1
                                  ? `–${p.completedTaxPeriods[p.completedTaxPeriods.length - 1]}`
                                  : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-2.5 py-2 text-slate-700">
                            {p.banks.length > 0 ? (
                              <div className="space-y-1">
                                <div className="flex flex-wrap gap-1">
                                  {p.banks.slice(0, 3).map((b, bi) => {
                                    const bStyle = resolveBankStyle(b.bankName, vietnamBanks);
                                    return (
                                      <span
                                        key={bi}
                                        style={{ backgroundColor: bStyle.colorHex, color: '#ffffff' }}
                                        className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                                        title={`${b.bankName} - ${b.accountNumber}`}
                                      >
                                        {b.bankName}
                                      </span>
                                    );
                                  })}
                                  {p.banks.length > 3 && (
                                    <span className="text-[10px] font-bold text-slate-600">
                                      +{p.banks.length - 3}
                                    </span>
                                  )}
                                </div>
                                {firstBankMonths.length > 0 && (
                                  <div className="text-emerald-700 font-semibold">
                                    Xong {firstBankMonths.length}T
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 text-slate-700">
                            {r.invoiceProviderLabel && (
                              <div className="font-semibold text-blue-700">{r.invoiceProviderLabel}</div>
                            )}
                            {p.portals.length > 0 ? (
                              <div className="text-slate-600">{p.portals.length} trang có MK</div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 text-slate-700">
                            {p.dataEntry ? (
                              <div>
                                {p.dataEntry.softwareMode}
                                {p.dataEntry.lastCompletedMonth > 0
                                  ? ` · T${p.dataEntry.lastCompletedMonth}`
                                  : ''}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            {r.errors.length > 0 ? (
                              <span className="text-red-600 font-semibold">{r.errors.join('; ')}</span>
                            ) : importMode === 'REPLACE' ? (
                              <span className="text-rose-700 font-semibold">Nạp mới</span>
                            ) : r.isExistingCompany ? (
                              <span className="text-blue-700 font-semibold">Cập nhật khác biệt</span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">Thêm mới</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-sm text-slate-600">
            Chế độ đang chọn:{' '}
            <strong className={importMode === 'REPLACE' ? 'text-rose-700' : 'text-blue-700'}>
              {importMode === 'MERGE' ? '1. Cập nhật thông minh' : '2. Nhập mới hoàn toàn'}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={validRows.length === 0 || importing || (importMode === 'REPLACE' && !confirmReplace)}
              onClick={handleConfirmImport}
              className={`px-4 py-2 text-sm font-bold text-white rounded-lg disabled:opacity-50 cursor-pointer ${
                importMode === 'REPLACE'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {importing
                ? 'Đang xử lý & phân bổ 5 thẻ...'
                : importMode === 'REPLACE'
                ? `Xóa cũ & Nạp mới ${validRows.length} đơn vị`
                : `Nhập / Cập nhật ${validRows.length} đơn vị`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
