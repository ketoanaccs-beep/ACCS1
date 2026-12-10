import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Info,
  Landmark,
  Layers,
  Upload,
  X,
} from 'lucide-react';
import { BulkBankItemInput, useWorkspace } from '../contexts/WorkspaceContext';
import {
  BankMatchResult,
  parseBankEntriesFromCell,
  resolveBankStyle,
} from '../data/vietnamBanks';
import { Company, LoanDocStatus, MONTHS_LIST } from '../types/models';

interface BulkImportBanksModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetYear?: number;
}

interface ParsedBankRow {
  rowNum: number;
  companyKey: string;
  companyName: string;
  matchedCompany: Company | null;
  bankName: string;
  rawBankName: string;
  matchType: BankMatchResult['matchType'];
  missingBankName?: boolean;
  accountNumber: string;
  year: number;
  clientSentMonths: string[];
  enteredMonths: string[];
  isClosed: boolean;
  note: string;
  hasLoan: boolean;
  loanDocStatus: LoanDocStatus;
  loanNote: string;
  debtReconciliationSent: boolean;
  debtNote: string;
  bankReviewNote: string;
  errors: string[];
}

const SAMPLE_BANK_ROWS = [
  {
    Ma_Cong_Ty: 'DN001',
    Ma_So_Thue: '0700881234',
    Ten_Cong_Ty: 'CÔNG TY TNHH MINH PHÁT',
    Ten_Ngan_Hang: 'Vietcombank',
    So_Tai_Khoan: '0011004567890',
    Nam: 2026,
    Khach_Gui_Sao_Ke: 'T1-T12',
    Da_Nhap_Phan_Mem: 'T1-T9',
    Trang_Thai_TK: 'Đang dùng',
    Ghi_Chu_TK: 'Tài khoản thanh toán chính (thu chi thường xuyên)',
    Co_Vay: 'Có',
    Ho_So_Vay: 'Đủ hồ sơ',
    Ghi_Chu_Vay: 'Hạn mức vay vốn lưu động 5 tỷ tại VCB Hà Nam',
    Doi_Chieu_Cong_No: 'Đã gửi',
    Ghi_Chu_Doi_Chieu: 'Đã gửi đối chiếu quý 3, khách đã ký xác nhận',
    Ghi_Chu_Chung_NH: 'Khách gửi sao kê đầy đủ đầu tháng',
  },
  {
    Ma_Cong_Ty: 'DN001',
    Ma_So_Thue: '0700881234',
    Ten_Cong_Ty: 'CÔNG TY TNHH MINH PHÁT',
    Ten_Ngan_Hang: 'BIDV',
    So_Tai_Khoan: '12410002345678',
    Nam: 2026,
    Khach_Gui_Sao_Ke: 'T1-T6',
    Da_Nhap_Phan_Mem: 'T1-T6',
    Trang_Thai_TK: 'Đang dùng',
    Ghi_Chu_TK: 'Tài khoản phụ vay vốn & bảo lãnh dự án',
    Co_Vay: 'Có',
    Ho_So_Vay: 'Đủ hồ sơ',
    Ghi_Chu_Vay: 'Đủ hợp đồng tín dụng BIDV',
    Doi_Chieu_Cong_No: 'Đã gửi',
    Ghi_Chu_Doi_Chieu: '',
    Ghi_Chu_Chung_NH: '',
  },
  {
    Ma_Cong_Ty: 'DN001',
    Ma_So_Thue: '0700881234',
    Ten_Cong_Ty: 'CÔNG TY TNHH MINH PHÁT',
    Ten_Ngan_Hang: 'Techcombank',
    So_Tai_Khoan: '19034567891011',
    Nam: 2026,
    Khach_Gui_Sao_Ke: 'T1-T10',
    Da_Nhap_Phan_Mem: 'T1-T8',
    Trang_Thai_TK: 'Đang dùng',
    Ghi_Chu_TK: 'Tài khoản thu tiền bán lẻ online & QR code',
    Co_Vay: 'Có',
    Ho_So_Vay: 'Đủ hồ sơ',
    Ghi_Chu_Vay: '',
    Doi_Chieu_Cong_No: 'Đã gửi',
    Ghi_Chu_Doi_Chieu: '',
    Ghi_Chu_Chung_NH: '',
  },
  {
    Ma_Cong_Ty: 'DN002',
    Ma_So_Thue: '0108999888',
    Ten_Cong_Ty: 'CÔNG TY CP XÂY DỰNG AN BÌNH',
    Ten_Ngan_Hang: 'MB Bank',
    So_Tai_Khoan: '0880123456789',
    Nam: 2026,
    Khach_Gui_Sao_Ke: 'T1-T8',
    Da_Nhap_Phan_Mem: 'T1-T6',
    Trang_Thai_TK: 'Đang dùng',
    Ghi_Chu_TK: 'TK nhận tạm ứng công trình chính',
    Co_Vay: 'Có',
    Ho_So_Vay: 'Thiếu hồ sơ',
    Ghi_Chu_Vay: 'Đang vay trung hạn máy xúc, thiếu khế ước nợ T7 và T8',
    Doi_Chieu_Cong_No: 'Chưa gửi',
    Ghi_Chu_Doi_Chieu: 'Đang đợi chốt khối lượng nghiệm thu tháng 9',
    Ghi_Chu_Chung_NH: 'Nhắc kế toán công ty gửi sao kê MB bổ sung',
  },
  {
    Ma_Cong_Ty: 'DN002',
    Ma_So_Thue: '0108999888',
    Ten_Cong_Ty: 'CÔNG TY CP XÂY DỰNG AN BÌNH',
    Ten_Ngan_Hang: 'Vietinbank',
    So_Tai_Khoan: '102000543210',
    Nam: 2026,
    Khach_Gui_Sao_Ke: 'T1-T4',
    Da_Nhap_Phan_Mem: 'T1-T3',
    Trang_Thai_TK: 'Đang dùng',
    Ghi_Chu_TK: 'Tài khoản chi trả lương công nhân dự án',
    Co_Vay: 'Có',
    Ho_So_Vay: 'Thiếu hồ sơ',
    Ghi_Chu_Vay: '',
    Doi_Chieu_Cong_No: 'Chưa gửi',
    Ghi_Chu_Doi_Chieu: '',
    Ghi_Chu_Chung_NH: '',
  },
  {
    Ma_Cong_Ty: 'HKD001',
    Ma_So_Thue: '8123456789',
    Ten_Cong_Ty: 'HỘ KINH DOANH TUẤN KIỆT',
    Ten_Ngan_Hang: 'Agribank',
    So_Tai_Khoan: '2500205123456',
    Nam: 2026,
    Khach_Gui_Sao_Ke: 'T1-T12',
    Da_Nhap_Phan_Mem: 'T1-T12',
    Trang_Thai_TK: 'Đang dùng',
    Ghi_Chu_TK: 'Tài khoản thanh toán nhập hàng thiết bị điện',
    Co_Vay: 'Không',
    Ho_So_Vay: 'Không vay',
    Ghi_Chu_Vay: '',
    Doi_Chieu_Cong_No: 'Đã gửi',
    Ghi_Chu_Doi_Chieu: 'Đã chốt công nợ đầy đủ với nhà phân phối',
    Ghi_Chu_Chung_NH: 'Đã hoàn tất sao kê cả năm',
  },
  {
    Ma_Cong_Ty: 'HKD001',
    Ma_So_Thue: '8123456789',
    Ten_Cong_Ty: 'HỘ KINH DOANH TUẤN KIỆT',
    Ten_Ngan_Hang: 'ACB',
    So_Tai_Khoan: '88996688',
    Nam: 2026,
    Khach_Gui_Sao_Ke: 'T1-T6',
    Da_Nhap_Phan_Mem: 'T1-T4',
    Trang_Thai_TK: 'Đang dùng',
    Ghi_Chu_TK: 'Tài khoản nhận chuyển khoản khách mua lẻ',
    Co_Vay: 'Không',
    Ho_So_Vay: 'Không vay',
    Ghi_Chu_Vay: '',
    Doi_Chieu_Cong_No: 'Đã gửi',
    Ghi_Chu_Doi_Chieu: '',
    Ghi_Chu_Chung_NH: '',
  },
];

const GUIDE_SHEET_DATA = [
  {
    Ten_Cot: 'Ma_Cong_Ty',
    Ten_Hien_Thi: 'Mã số công ty / hộ KD',
    Bat_Buoc: 'Bắt buộc (hoặc MST)',
    Mo_Ta: 'Mã nội bộ quản lý (VD: DN001, DN002, HKD001). Dùng để liên kết đúng tài khoản vào công ty.',
    Vi_Du: 'DN001',
  },
  {
    Ten_Cot: 'Ma_So_Thue',
    Ten_Hien_Thi: 'Mã số thuế',
    Bat_Buoc: 'Khuyến nghị',
    Mo_Ta: 'Mã số thuế của công ty hoặc hộ kinh doanh (dùng tìm kiếm và liên kết tự động nếu không nhớ mã).',
    Vi_Du: '0700881234',
  },
  {
    Ten_Cot: 'Ten_Cong_Ty',
    Ten_Hien_Thi: 'Tên công ty / hộ KD',
    Bat_Buoc: 'Bắt buộc',
    Mo_Ta: 'Tên đầy đủ của công ty hoặc hộ kinh doanh để đối chiếu kiểm tra.',
    Vi_Du: 'CÔNG TY TNHH MINH PHÁT',
  },
  {
    Ten_Cot: 'Ten_Ngan_Hang',
    Ten_Hien_Thi: 'Tên ngân hàng',
    Bat_Buoc: 'Bắt buộc',
    Mo_Ta: 'Tên ngân hàng mở tài khoản (VD: Vietcombank, BIDV, Techcombank, MB Bank, Vietinbank, Agribank, ACB, VPBank...)',
    Vi_Du: 'Vietcombank',
  },
  {
    Ten_Cot: 'So_Tai_Khoan',
    Ten_Hien_Thi: 'Số tài khoản ngân hàng',
    Bat_Buoc: 'Bắt buộc',
    Mo_Ta: 'Số tài khoản ngân hàng của doanh nghiệp / hộ KD (chỉ điền số hoặc ký tự tài khoản).',
    Vi_Du: '0011004567890',
  },
  {
    Ten_Cot: 'Nam',
    Ten_Hien_Thi: 'Năm theo dõi',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Năm kế toán theo dõi ngân hàng (mặc định lấy 2026 nếu để trống).',
    Vi_Du: '2026',
  },
  {
    Ten_Cot: 'Khach_Gui_Sao_Ke',
    Ten_Hien_Thi: 'Tháng khách đã gửi sao kê',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Các tháng khách hàng đã nộp/gửi sao kê. Có thể ghi: "T1-T12", "T1-T6", "1-6", "T1,T2,T3" hoặc "Đủ cả năm".',
    Vi_Du: 'T1-T12',
  },
  {
    Ten_Cot: 'Da_Nhap_Phan_Mem',
    Ten_Hien_Thi: 'Tháng đã nhập PM',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Các tháng kế toán viên đã nhập sao kê vào phần mềm kế toán. Cú pháp tương tự: "T1-T9", "1-9", "T1,T2".',
    Vi_Du: 'T1-T9',
  },
  {
    Ten_Cot: 'Trang_Thai_TK',
    Ten_Hien_Thi: 'Trạng thái tài khoản',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Ghi "Đang dùng" (mặc định) hoặc "Đã đóng".',
    Vi_Du: 'Đang dùng',
  },
  {
    Ten_Cot: 'Ghi_Chu_TK',
    Ten_Hien_Thi: 'Ghi chú tài khoản',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Ghi chú riêng của số tài khoản này (VD: TK thanh toán chính, TK thu tiền online, TK tiền gửi kỳ hạn...)',
    Vi_Du: 'TK thanh toán chính',
  },
  {
    Ten_Cot: 'Co_Vay',
    Ten_Hien_Thi: 'Khoản vay ngân hàng',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Ghi "Có" nếu công ty có khoản vay ngân hàng; ghi "Không" nếu không vay.',
    Vi_Du: 'Có',
  },
  {
    Ten_Cot: 'Ho_So_Vay',
    Ten_Hien_Thi: 'Tình trạng hồ sơ vay',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Ghi "Đủ hồ sơ", "Thiếu hồ sơ" hoặc "Không vay".',
    Vi_Du: 'Đủ hồ sơ',
  },
  {
    Ten_Cot: 'Ghi_Chu_Vay',
    Ten_Hien_Thi: 'Ghi chú khoản vay',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Chi tiết hồ sơ vay, hạn mức, số hợp đồng tín dụng hoặc tài liệu còn thiếu cần bổ sung.',
    Vi_Du: 'Hạn mức 5 tỷ, thiếu khế ước nợ T8',
  },
  {
    Ten_Cot: 'Doi_Chieu_Cong_No',
    Ten_Hien_Thi: 'Đối chiếu công nợ',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Ghi "Đã gửi" nếu đã gửi đối chiếu công nợ cho khách, hoặc "Chưa gửi".',
    Vi_Du: 'Đã gửi',
  },
  {
    Ten_Cot: 'Ghi_Chu_Doi_Chieu',
    Ten_Hien_Thi: 'Ghi chú đối chiếu công nợ',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Nội dung phản hồi hoặc tiến độ ký xác nhận đối chiếu công nợ.',
    Vi_Du: 'Đã xác nhận quý 3',
  },
  {
    Ten_Cot: 'Ghi_Chu_Chung_NH',
    Ten_Hien_Thi: 'Ghi chú ngân hàng chung',
    Bat_Buoc: 'Tùy chọn',
    Mo_Ta: 'Lưu ý chung của cả đơn vị khi theo dõi ngân hàng.',
    Vi_Du: 'Sao kê đầy đủ',
  },
];

function normalizeText(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function stripCompanyPrefixes(s: string): string {
  return normalizeText(s)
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

function normalizeTaxNoZero(s: string): string {
  return String(s || '').replace(/\D/g, '').replace(/^0+/, '');
}

function parseMonthsList(raw: string): string[] {
  if (!raw) return [];
  const text = raw.replace(/\s+/g, ' ').trim().toLowerCase();
  if (
    text.includes('du') ||
    text.includes('ca nam') ||
    text.includes('all') ||
    text === '12' ||
    text === '1-12' ||
    text === 't1-t12'
  ) {
    return [...MONTHS_LIST];
  }

  const result = new Set<string>();

  // Check ranges like T1-T6, 1-6, T1..T9
  const rangeRegex = /(?:t)?(\d{1,2})\s*[-–..~]+\s*(?:t)?(\d{1,2})/gi;
  let rangeMatch: RegExpExecArray | null;
  let matchedRange = false;
  while ((rangeMatch = rangeRegex.exec(text)) !== null) {
    matchedRange = true;
    const start = Math.max(1, Math.min(12, parseInt(rangeMatch[1], 10)));
    const end = Math.max(1, Math.min(12, parseInt(rangeMatch[2], 10)));
    for (let m = Math.min(start, end); m <= Math.max(start, end); m++) {
      result.add(`T${m}`);
    }
  }

  if (!matchedRange) {
    const tokens = text.split(/[,;\s/]+/);
    tokens.forEach((tok) => {
      const clean = tok.replace(/^t/i, '').trim();
      const num = parseInt(clean, 10);
      if (!isNaN(num) && num >= 1 && num <= 12) {
        result.add(`T${num}`);
      }
    });
  }

  return MONTHS_LIST.filter((m) => result.has(m));
}

export const BulkImportBanksModal: React.FC<BulkImportBanksModalProps> = ({
  isOpen,
  onClose,
  targetYear = 2026,
}) => {
  const { companies, vietnamBanks, bulkCreateBankAccounts, showToast } = useWorkspace();

  const [activeTab, setActiveTab] = useState<'UPLOAD' | 'PASTE'>('UPLOAD');
  const [pasteContent, setPasteContent] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [workbookCache, setWorkbookCache] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedBankRow[]>([]);
  const [skippedNoBankCount, setSkippedNoBankCount] = useState(0);
  const [importSummary, setImportSummary] = useState<{ accounts: number; companies: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(true);

  // Build lookup index of companies (exact code, tax, tax-no-leading-zero, full name, core name)
  const companyLookups = useMemo(() => {
    const byCode = new Map<string, Company>();
    const byTax = new Map<string, Company>();
    const byTaxNoZero = new Map<string, Company>();
    const byName = new Map<string, Company>();
    const byCoreName = new Map<string, Company>();

    companies.forEach((c) => {
      if (c.internalCode) byCode.set(normalizeText(c.internalCode), c);
      if (c.taxCode) {
        byTax.set(normalizeText(c.taxCode), c);
        const nz = normalizeTaxNoZero(c.taxCode);
        if (nz) byTaxNoZero.set(nz, c);
      }
      if (c.name) {
        byName.set(normalizeText(c.name), c);
        const core = stripCompanyPrefixes(c.name);
        if (core.length >= 2) byCoreName.set(core, c);
      }
    });

    return { byCode, byTax, byTaxNoZero, byName, byCoreName };
  }, [companies]);

  // Match row to existing company
  const findMatchingCompany = (code: string, tax: string, name: string): Company | null => {
    const nCode = normalizeText(code);
    if (nCode && companyLookups.byCode.has(nCode)) {
      return companyLookups.byCode.get(nCode)!;
    }
    const nTax = normalizeText(tax);
    if (nTax && companyLookups.byTax.has(nTax)) {
      return companyLookups.byTax.get(nTax)!;
    }
    const nTaxNoZero = normalizeTaxNoZero(tax);
    if (nTaxNoZero && companyLookups.byTaxNoZero.has(nTaxNoZero)) {
      return companyLookups.byTaxNoZero.get(nTaxNoZero)!;
    }
    const nName = normalizeText(name);
    if (nName && companyLookups.byName.has(nName)) {
      return companyLookups.byName.get(nName)!;
    }
    const coreName = stripCompanyPrefixes(name);
    if (coreName && companyLookups.byCoreName.has(coreName)) {
      return companyLookups.byCoreName.get(coreName)!;
    }

    // Fuzzy check by name contains (tolerate short names like "A-One" or "Hà Nam Ninh")
    if (coreName.length >= 3 || nName.length >= 4) {
      const target = coreName.length >= 3 ? coreName : nName;
      const match = companies.find((c) => {
        const cn = stripCompanyPrefixes(c.name) || normalizeText(c.name);
        return cn.length >= 3 && (cn.includes(target) || target.includes(cn));
      });
      if (match) return match;
    }

    return null;
  };

  // Convert raw row array to ParsedBankRow (supports both 1-bank-per-row and multi-bank ";"-separated cells)
  const parseRowsFromRaw = (rows: Record<string, unknown>[]) => {
    const parsed: ParsedBankRow[] = [];
    let skippedEmpty = 0;

    rows.forEach((r, idx) => {
      // Check exact normalized key match FIRST, then fallback to contains
      const getVal = (aliases: string[], allowContains = false): string => {
        const normAliases = aliases.map(normalizeText);
        for (const [key, val] of Object.entries(r)) {
          const nKey = normalizeText(key);
          if (normAliases.includes(nKey)) {
            return String(val ?? '').replace(/\s+/g, ' ').trim();
          }
        }
        if (allowContains) {
          for (const [key, val] of Object.entries(r)) {
            const nKey = normalizeText(key);
            if (normAliases.some((a) => nKey.includes(a))) {
              return String(val ?? '').replace(/\s+/g, ' ').trim();
            }
          }
        }
        return '';
      };

      const code = getVal(['Ma_Cong_Ty', 'Mã công ty', 'Mã DN', 'Mã HKD', 'Ma_Noi_Bo']);
      const tax = getVal(['Ma_So_Thue', 'Mã số thuế', 'MST']);
      const name = getVal(['Ten_Cong_Ty', 'Tên công ty', 'Tên đơn vị', 'Tên doanh nghiệp', 'Tên hộ KD']);
      const bankCell = getVal([
        'Ten_Ngan_Hang',
        'Tên ngân hàng',
        'Ngan_Hang',
        'Ngân hàng',
        'Tai_Khoan_Ngan_Hang',
        'TK_Ngan_Hang',
        'Bank',
      ]);
      const accNum = getVal(['So_Tai_Khoan', 'Số tài khoản', 'Số TK', 'STK']);
      const yearStr = getVal(['Nam', 'Năm', 'Năm theo dõi']);
      const nhDoneStr = getVal(['NH_Da_Lam_Thang', 'Ngan_Hang_Da_Lam', 'Thang_NH_Da_Lam', 'Sao_Ke_Da_Lam']);
      const clientSentStr =
        getVal(['Khach_Gui_Sao_Ke', 'Tháng khách gửi', 'Sao kê gửi', 'Khách gửi']) || nhDoneStr;
      const enteredStr =
        getVal(['Da_Nhap_Phan_Mem', 'Đã nhập phần mềm', 'Đã nhập', 'Nhập PM']) || nhDoneStr;
      const statusStr = getVal(['Trang_Thai_TK', 'Trạng thái TK']);
      const note = getVal(['Ghi_Chu_TK', 'Ghi chú tài khoản', 'Ghi_Chu', 'Ghi chú']);
      const loanStr = getVal(['Co_Vay', 'Có vay', 'Khoản vay']);
      const loanDocStr = getVal(['Ho_So_Vay', 'Hồ sơ vay', 'Tình trạng vay']);
      const loanNote = getVal(['Ghi_Chu_Vay', 'Ghi chú vay']);
      const debtStr = getVal(['Doi_Chieu_Cong_No', 'Doi_Chieu_CN', 'Đối chiếu công nợ', 'Đối chiếu']);
      const debtNote = getVal(['Ghi_Chu_Doi_Chieu', 'Ghi chú đối chiếu']);
      const bankReviewNote = getVal(['Ghi_Chu_Chung_NH', 'Ghi chú chung NH', 'Ghi chú chung']);

      // Skip completely empty rows
      if (!bankCell && !accNum && !name && !code && !tax) return;

      // If company row exists but both bankCell and accNum are empty, skip gracefully instead of throwing error
      if (!bankCell && !accNum) {
        skippedEmpty++;
        return;
      }

      const matched = findMatchingCompany(code, tax, name);
      const year = parseInt(yearStr, 10) || targetYear;
      const isClosed =
        normalizeText(statusStr).includes('dong') ||
        normalizeText(statusStr).includes('closed');

      const normLoan = normalizeText(loanStr);
      const normLoanDoc = normalizeText(loanDocStr);
      const hasLoan =
        normLoan === 'co' ||
        normLoan === 'yes' ||
        normLoan === '1' ||
        normLoan === 'x' ||
        normLoan.includes('covay') ||
        normLoanDoc.includes('du') ||
        normLoanDoc.includes('thieu');

      let loanDocStatus: LoanDocStatus = 'KHONG_VAY';
      if (hasLoan) {
        loanDocStatus = normLoanDoc.includes('thieu') ? 'THIEU_HO_SO' : 'DU_HO_SO';
      }

      const normDebt = normalizeText(debtStr);
      const debtReconciliationSent =
        normDebt.includes('dagui') ||
        normDebt === 'co' ||
        normDebt === 'roi' ||
        normDebt === 'xong' ||
        normDebt === 'yes';

      const parsedEntries = bankCell
        ? parseBankEntriesFromCell(bankCell, vietnamBanks, accNum)
        : [
            {
              rawEntry: accNum,
              rawBankName: '',
              bankName: 'Chưa rõ NH',
              matchedBank: null,
              matchType: 'unknown' as const,
              accountNumber: accNum,
              missingBankName: true,
            },
          ];

      parsedEntries.forEach((entry) => {
        const errors: string[] = [];
        if (!matched && !code && !name && !tax) {
          errors.push('Thiếu Mã công ty, MST hoặc Tên công ty để liên kết.');
        } else if (!matched) {
          errors.push(
            `Chưa tìm thấy đơn vị "${name || code || tax}" trong danh sách hệ thống. Hãy nhập công ty trước ở Danh sách DN.`
          );
        }

        parsed.push({
          rowNum: idx + 1,
          companyKey: code || tax || name,
          companyName: matched?.name || name || 'Chưa xác định',
          matchedCompany: matched,
          bankName: entry.bankName,
          rawBankName: entry.rawBankName,
          matchType: entry.matchType,
          missingBankName: entry.missingBankName,
          accountNumber: entry.accountNumber,
          year,
          clientSentMonths: parseMonthsList(clientSentStr),
          enteredMonths: parseMonthsList(enteredStr),
          isClosed,
          note: entry.missingBankName
            ? [note, 'Lưu ý: File Excel thiếu tên NH trước dấu "-"'].filter(Boolean).join(' · ')
            : note,
          hasLoan,
          loanDocStatus,
          loanNote,
          debtReconciliationSent,
          debtNote,
          bankReviewNote,
          errors,
        });
      });
    });

    setSkippedNoBankCount(skippedEmpty);
    setParsedRows(parsed);
  };

  const loadSheetFromWb = (wb: XLSX.WorkBook, sheetName: string) => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    setSelectedSheet(sheetName);
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });

    const headerKeywords = new Set([
      'macongty',
      'masocongty',
      'masothue',
      'mst',
      'tencongty',
      'tendonvi',
      'tennganhang',
      'nganhang',
      'sotaikhoan',
      'stk',
      'khachguisaoke',
      'danhapphanmem',
      'nhdalamthang',
    ]);

    let headerIdx = 0;
    let bestScore = -1;
    for (let r = 0; r < Math.min(8, matrix.length); r++) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      let score = 0;
      row.forEach((cell) => {
        if (headerKeywords.has(normalizeText(String(cell ?? '')))) score += 1;
      });
      if (score > bestScore) {
        bestScore = score;
        headerIdx = r;
      }
    }

    const headers = (matrix[headerIdx] || []).map(
      (c, idx) => String(c ?? '').replace(/\s+/g, ' ').trim() || `COL_${idx}`
    );
    const json: Record<string, unknown>[] = [];
    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const row = Array.isArray(matrix[r]) ? matrix[r] : [];
      const obj: Record<string, unknown> = {};
      let hasVal = false;
      headers.forEach((h, cIdx) => {
        const val = String(row[cIdx] ?? '').replace(/\s+/g, ' ').trim();
        if (val !== '') hasVal = true;
        obj[h] = val;
      });
      if (hasVal) json.push(obj);
    }

    parseRowsFromRaw(json);
  };

  // Handle Excel File Drop / Upload (with smart header-row scanning + sheet selector)
  const handleFileUpload = async (file: File) => {
    setSelectedFile(file);
    setErrorMsg(null);
    setImportSummary(null);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const names = wb.SheetNames || [];
      setWorkbookCache(wb);
      setSheetNames(names);
      const sheetName =
        names.find((n) => !normalizeText(n).includes('huongdan')) || names[0];
      if (sheetName) {
        loadSheetFromWb(wb, sheetName);
      }
    } catch {
      setErrorMsg('Không thể đọc tệp Excel. Vui lòng kiểm tra định dạng tệp (.xlsx, .xls, .csv).');
    }
  };

  // Handle Clipboard Paste
  const handlePasteParse = () => {
    if (!pasteContent.trim()) return;
    setErrorMsg(null);
    try {
      const lines = pasteContent.trim().split(/\r?\n/);
      if (lines.length < 2) {
        setErrorMsg('Vui lòng dán ít nhất 1 dòng tiêu đề và 1 dòng dữ liệu.');
        return;
      }

      const headers = lines[0].split('\t').map((h) => h.trim());
      const rawRows: Record<string, unknown>[] = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split('\t');
        const rowObj: Record<string, unknown> = {};
        headers.forEach((h, colIdx) => {
          rowObj[h] = cols[colIdx] ? cols[colIdx].trim() : '';
        });
        rawRows.push(rowObj);
      }

      parseRowsFromRaw(rawRows);
    } catch {
      setErrorMsg('Không thể phân tích dữ liệu dán. Hãy copy trực tiếp các hàng từ Excel và dán lại.');
    }
  };

  // Download Sample Excel file (.xlsx) with 2 sheets
  const downloadExcelTemplate = () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Sample data
    const wsData = XLSX.utils.json_to_sheet(SAMPLE_BANK_ROWS);
    // Set column widths
    wsData['!cols'] = [
      { wch: 14 }, // Ma_Cong_Ty
      { wch: 14 }, // Ma_So_Thue
      { wch: 32 }, // Ten_Cong_Ty
      { wch: 18 }, // Ten_Ngan_Hang
      { wch: 20 }, // So_Tai_Khoan
      { wch: 8 },  // Nam
      { wch: 20 }, // Khach_Gui_Sao_Ke
      { wch: 20 }, // Da_Nhap_Phan_Mem
      { wch: 14 }, // Trang_Thai_TK
      { wch: 35 }, // Ghi_Chu_TK
      { wch: 10 }, // Co_Vay
      { wch: 14 }, // Ho_So_Vay
      { wch: 35 }, // Ghi_Chu_Vay
      { wch: 18 }, // Doi_Chieu_Cong_No
      { wch: 30 }, // Ghi_Chu_Doi_Chieu
      { wch: 30 }, // Ghi_Chu_Chung_NH
    ];
    XLSX.utils.book_append_sheet(wb, wsData, 'Mau_Nhap_Ngan_Hang');

    // Sheet 2: Guide & explanations
    const wsGuide = XLSX.utils.json_to_sheet(GUIDE_SHEET_DATA);
    wsGuide['!cols'] = [
      { wch: 18 },
      { wch: 26 },
      { wch: 18 },
      { wch: 55 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Huong_Dan_Dien_Cot');

    XLSX.writeFile(wb, 'Mau_Nhap_Ngan_Hang_Nhieu_Tai_Khoan.xlsx');
  };

  // Download Sample CSV file (.csv) with UTF-8 BOM
  const downloadCsvTemplate = () => {
    const ws = XLSX.utils.json_to_sheet(SAMPLE_BANK_ROWS);
    const csvContent = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Mau_Nhap_Ngan_Hang_Nhieu_Tai_Khoan.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Group parsed rows by company for preview
  const groupedByCompany = useMemo(() => {
    const map = new Map<string, { companyName: string; code: string; matched: boolean; rows: ParsedBankRow[] }>();
    parsedRows.forEach((r) => {
      const key = r.matchedCompany?.id || r.companyKey;
      const group = map.get(key) || {
        companyName: r.matchedCompany?.name || r.companyName,
        code: r.matchedCompany?.internalCode || r.companyKey,
        matched: Boolean(r.matchedCompany),
        rows: [],
      };
      group.rows.push(r);
      map.set(key, group);
    });
    return Array.from(map.values());
  }, [parsedRows]);

  const validRowsCount = parsedRows.filter((r) => r.matchedCompany && r.bankName).length;
  const invalidRowsCount = parsedRows.length - validRowsCount;

  // Execute Bulk Import
  const handleExecuteImport = async () => {
    const validRows = parsedRows.filter((r) => r.matchedCompany && r.bankName);
    if (validRows.length === 0) {
      setErrorMsg('Không có dòng dữ liệu hợp lệ để nhập.');
      return;
    }

    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const items: BulkBankItemInput[] = validRows.map((r) => ({
        companyId: r.matchedCompany!.id,
        bankName: r.bankName,
        accountNumber: r.accountNumber,
        isClosed: r.isClosed,
        year: r.year,
        clientSentMonths: r.clientSentMonths,
        enteredMonths: r.enteredMonths,
        note: r.note,
        companyUpdate: {
          hasLoan: r.hasLoan,
          loanDocStatus: r.loanDocStatus,
          loanNote: r.loanNote,
          debtReconciliationSent: r.debtReconciliationSent,
          debtNote: r.debtNote,
          bankReviewNote: r.bankReviewNote,
        },
      }));

      const res = await bulkCreateBankAccounts(items, targetYear);
      setImportSummary({
        accounts: res.accountsCreated,
        companies: res.companiesUpdated,
      });
      setTimeout(() => {
        onClose();
      }, 2000);
    } catch {
      setErrorMsg('Đã xảy ra lỗi khi nhập dữ liệu ngân hàng.');
      showToast('Lỗi khi nhập dữ liệu ngân hàng.');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/10 rounded-xl">
              <Landmark className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-bold text-base sm:text-lg">
                Nhập hàng loạt Ngân hàng từ Excel (Hỗ trợ 1 công ty nhiều tài khoản)
              </h2>
              <p className="text-xs text-blue-100 mt-0.5">
                Tải file mẫu chuẩn, hướng dẫn điền nhiều ngân hàng cho 1 công ty, tự động liên kết và cập nhật tiến độ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Action Bar: Download Templates */}
          <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                <h3 className="font-bold text-sm text-blue-950">
                  Tải file mẫu Excel chuẩn để nhập dữ liệu
                </h3>
              </div>
              <p className="text-xs text-blue-800 leading-relaxed">
                File mẫu đã có sẵn <strong>7 dòng dữ liệu thực tế mẫu</strong> minh họa trường hợp công ty có <strong>2 đến 3 tài khoản ngân hàng</strong> (Vietcombank, BIDV, MB Bank...).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={downloadExcelTemplate}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Tải file Excel mẫu (.xlsx)
              </button>
              <button
                type="button"
                onClick={downloadCsvTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                Bản CSV (.csv)
              </button>
            </div>
          </div>

          {/* Collapsible Visual Guide */}
          <div className="border border-amber-200 bg-amber-50/60 rounded-2xl overflow-hidden">
            <div
              onClick={() => setShowGuide(!showGuide)}
              className="px-5 py-3.5 flex items-center justify-between cursor-pointer select-none bg-amber-100/50"
            >
              <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-amber-900">
                <HelpCircle className="w-4 h-4 text-amber-700" />
                <span>HƯỚNG DẪN ĐIỀN KHI 1 CÔNG TY CÓ NHIỀU TÀI KHOẢN NGÂN HÀNG</span>
              </div>
              <span className="text-xs font-semibold text-amber-700">
                {showGuide ? 'Thu gọn ▲' : 'Xem hướng dẫn chi tiết ▼'}
              </span>
            </div>

            {showGuide && (
              <div className="p-5 space-y-4 text-xs text-amber-950 border-t border-amber-200">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3 bg-white rounded-xl border border-amber-200 shadow-xs space-y-1">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center text-[11px] font-bold">1</span>
                      <span>Nhận cả 2 kiểu cột Excel</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Hỗ trợ cả bảng <strong>tách riêng</strong> (<code>Ten_Ngan_Hang</code> + <code>So_Tai_Khoan</code>) lẫn cột <strong>gộp</strong> (<code>Ngan_Hang</code> = <code>Vietinbank-1020...; Á Châu-6600...</code>) và <code>NH_Da_Lam_Thang</code>.
                    </p>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-amber-200 shadow-xs space-y-1">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center text-[11px] font-bold">2</span>
                      <span>Tự nhận diện tên NH gần đúng</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Tự động lọc khoảng trắng thừa &amp; khớp thông minh: <code>Viettinbank</code> → <strong>VietinBank</strong>, <code>TP BANK</code> → <strong>TPBank</strong>, <code>LP BANK</code> → <strong>LPBank</strong>, <code>Á Châu</code> → <strong>ACB</strong>, <code>VCB</code> → <strong>Vietcombank</strong>.
                    </p>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-amber-200 shadow-xs space-y-1">
                    <div className="font-bold text-amber-900 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center text-[11px] font-bold">3</span>
                      <span>Khớp công ty &amp; tích tháng</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Khớp theo <strong>Mã CT / MST</strong> (kể cả mất số 0 đầu) hoặc <strong>Tên công ty</strong>. Cột tháng ghi <code>T1-T9</code>, <code>1-6</code>, <code>T1,T2</code> hoặc <code>Đủ cả năm</code>.
                    </p>
                  </div>
                </div>

                {/* Example Mini Table */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    Bảng mẫu trực quan (Trích xuất từ file Excel mẫu):
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-amber-200 bg-white">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-amber-100/70 text-amber-900 font-semibold border-b border-amber-200">
                        <tr>
                          <th className="px-3 py-2">Mã công ty</th>
                          <th className="px-3 py-2">Tên công ty</th>
                          <th className="px-3 py-2">Tên ngân hàng</th>
                          <th className="px-3 py-2">Số tài khoản</th>
                          <th className="px-3 py-2">Sao kê gửi</th>
                          <th className="px-3 py-2">Đã nhập PM</th>
                          <th className="px-3 py-2">Có vay?</th>
                          <th className="px-3 py-2">Hồ sơ vay</th>
                          <th className="px-3 py-2">Đối chiếu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-amber-100 text-slate-700">
                        <tr className="bg-blue-50/40">
                          <td className="px-3 py-1.5 font-mono font-bold text-blue-700">DN001</td>
                          <td className="px-3 py-1.5 font-medium">CÔNG TY TNHH MINH PHÁT</td>
                          <td className="px-3 py-1.5 font-bold text-slate-900">Vietcombank</td>
                          <td className="px-3 py-1.5 font-mono">0011004567890</td>
                          <td className="px-3 py-1.5 font-mono text-emerald-700">T1-T12</td>
                          <td className="px-3 py-1.5 font-mono text-blue-700">T1-T9</td>
                          <td className="px-3 py-1.5 font-semibold text-emerald-700">Có</td>
                          <td className="px-3 py-1.5">Đủ hồ sơ</td>
                          <td className="px-3 py-1.5">Đã gửi</td>
                        </tr>
                        <tr className="bg-blue-50/40">
                          <td className="px-3 py-1.5 font-mono font-bold text-blue-700">DN001</td>
                          <td className="px-3 py-1.5 font-medium">CÔNG TY TNHH MINH PHÁT</td>
                          <td className="px-3 py-1.5 font-bold text-slate-900">BIDV</td>
                          <td className="px-3 py-1.5 font-mono">12410002345678</td>
                          <td className="px-3 py-1.5 font-mono text-emerald-700">T1-T6</td>
                          <td className="px-3 py-1.5 font-mono text-blue-700">T1-T6</td>
                          <td className="px-3 py-1.5 font-semibold text-emerald-700">Có</td>
                          <td className="px-3 py-1.5">Đủ hồ sơ</td>
                          <td className="px-3 py-1.5">Đã gửi</td>
                        </tr>
                        <tr className="bg-blue-50/40">
                          <td className="px-3 py-1.5 font-mono font-bold text-blue-700">DN001</td>
                          <td className="px-3 py-1.5 font-medium">CÔNG TY TNHH MINH PHÁT</td>
                          <td className="px-3 py-1.5 font-bold text-slate-900">Techcombank</td>
                          <td className="px-3 py-1.5 font-mono">19034567891011</td>
                          <td className="px-3 py-1.5 font-mono text-emerald-700">T1-T10</td>
                          <td className="px-3 py-1.5 font-mono text-blue-700">T1-T8</td>
                          <td className="px-3 py-1.5 font-semibold text-emerald-700">Có</td>
                          <td className="px-3 py-1.5">Đủ hồ sơ</td>
                          <td className="px-3 py-1.5">Đã gửi</td>
                        </tr>
                        <tr className="bg-purple-50/40">
                          <td className="px-3 py-1.5 font-mono font-bold text-purple-700">DN002</td>
                          <td className="px-3 py-1.5 font-medium">CÔNG TY CP XÂY DỰNG AN BÌNH</td>
                          <td className="px-3 py-1.5 font-bold text-slate-900">MB Bank</td>
                          <td className="px-3 py-1.5 font-mono">0880123456789</td>
                          <td className="px-3 py-1.5 font-mono text-emerald-700">T1-T8</td>
                          <td className="px-3 py-1.5 font-mono text-blue-700">T1-T6</td>
                          <td className="px-3 py-1.5 font-semibold text-emerald-700">Có</td>
                          <td className="px-3 py-1.5 text-rose-600 font-semibold">Thiếu hồ sơ</td>
                          <td className="px-3 py-1.5 text-amber-700 font-semibold">Chưa gửi</td>
                        </tr>
                        <tr className="bg-purple-50/40">
                          <td className="px-3 py-1.5 font-mono font-bold text-purple-700">DN002</td>
                          <td className="px-3 py-1.5 font-medium">CÔNG TY CP XÂY DỰNG AN BÌNH</td>
                          <td className="px-3 py-1.5 font-bold text-slate-900">Vietinbank</td>
                          <td className="px-3 py-1.5 font-mono">102000543210</td>
                          <td className="px-3 py-1.5 font-mono text-emerald-700">T1-T4</td>
                          <td className="px-3 py-1.5 font-mono text-blue-700">T1-T3</td>
                          <td className="px-3 py-1.5 font-semibold text-emerald-700">Có</td>
                          <td className="px-3 py-1.5 text-rose-600 font-semibold">Thiếu hồ sơ</td>
                          <td className="px-3 py-1.5 text-amber-700 font-semibold">Chưa gửi</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input Method Selector (Upload File vs Paste Text) */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTab('UPLOAD')}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'UPLOAD'
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>1. Tải tệp Excel lên (.xlsx, .xls, .csv)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('PASTE')}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'PASTE'
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardPaste className="w-4 h-4" />
                <span>2. Dán trực tiếp từ bảng tính (Ctrl + V)</span>
              </button>
            </div>

            {activeTab === 'UPLOAD' ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
                }}
                className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-8 text-center bg-slate-50/50 hover:bg-blue-50/20 transition-all cursor-pointer"
                onClick={() => document.getElementById('bankFileInput')?.click()}
              >
                <input
                  id="bankFileInput"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  }}
                />
                <div className="flex flex-col items-center gap-2">
                  <div className="p-3 bg-blue-100 text-blue-700 rounded-2xl">
                    <FileSpreadsheet className="w-8 h-8" />
                  </div>
                  <div className="font-semibold text-sm text-slate-800">
                    {selectedFile ? selectedFile.name : 'Kéo thả tệp Excel vào đây hoặc bấm để chọn tệp'}
                  </div>
                  <p className="text-xs text-slate-500 max-w-sm">
                    Hỗ trợ tệp định dạng .xlsx, .xls, .csv. Bấm vào tệp mẫu ở trên để điền sẵn theo chuẩn.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={pasteContent}
                  onChange={(e) => setPasteContent(e.target.value)}
                  placeholder="Sao chép các dòng trong Excel (bao gồm cả dòng tiêu đề) và dán vào đây (Ctrl + V)..."
                  className="w-full p-3.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handlePasteParse}
                    disabled={!pasteContent.trim()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    Phân tích dữ liệu đã dán
                  </button>
                </div>
              </div>
            )}
            {sheetNames.length > 1 && workbookCache && (
              <div className="flex items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                <span className="font-semibold text-slate-700">Chọn Sheet dữ liệu:</span>
                <select
                  value={selectedSheet}
                  onChange={(e) => loadSheetFromWb(workbookCache, e.target.value)}
                  className="px-2.5 py-1 border border-slate-300 rounded bg-white font-semibold text-slate-900"
                >
                  {sheetNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Parsed Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-4 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-700" />
                  <h3 className="font-bold text-sm text-slate-900">
                    Kết quả phân tích: {parsedRows.length} tài khoản thuộc {groupedByCompany.length} đơn vị
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                    ✓ Hợp lệ: {validRowsCount} tài khoản
                  </span>
                  {skippedNoBankCount > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-medium">
                      Bỏ qua {skippedNoBankCount} dòng trống NH
                    </span>
                  )}
                  {invalidRowsCount > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                      ⚠ Chưa khớp công ty: {invalidRowsCount}
                    </span>
                  )}
                </div>
              </div>

              {/* Grouped Accordion / List */}
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {groupedByCompany.map((group, gIdx) => (
                  <div
                    key={gIdx}
                    className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs"
                  >
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="font-bold text-xs text-slate-900 truncate">
                          {group.companyName}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-slate-200 text-slate-700">
                          {group.code}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800 shrink-0">
                        {group.rows.length} tài khoản ngân hàng
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {group.rows.map((r, rIdx) => {
                        const style = resolveBankStyle(r.bankName, vietnamBanks);
                        const wasNormalized =
                          r.rawBankName &&
                          r.rawBankName.toLowerCase() !== r.bankName.toLowerCase() &&
                          r.matchType !== 'unknown';
                        return (
                        <div
                          key={rIdx}
                          className={`px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                            r.errors.length > 0 ? 'bg-rose-50/70' : 'hover:bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-slate-400 font-mono text-[11px]">#{r.rowNum}</span>
                            <div>
                              <div className="font-bold text-slate-900 flex flex-wrap items-center gap-2">
                                <span
                                  style={{ backgroundColor: style.colorHex, color: '#ffffff' }}
                                  className="px-2 py-0.5 rounded text-[11px] font-bold"
                                >
                                  {r.bankName}
                                </span>
                                <span className="font-mono font-semibold text-blue-700 text-[11px]">
                                  {r.accountNumber || '(Chưa có số TK)'}
                                </span>
                                {wasNormalized && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-indigo-50 border border-indigo-200 text-indigo-700 font-medium">
                                    Nhận diện từ &quot;{r.rawBankName}&quot;
                                  </span>
                                )}
                                {r.missingBankName && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 font-semibold">
                                    Thiếu tên NH
                                  </span>
                                )}
                                {r.isClosed && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-200 text-slate-600">
                                    Đã đóng
                                  </span>
                                )}
                              </div>
                              {r.errors.length > 0 ? (
                                <div className="text-[11px] text-rose-700 font-semibold mt-0.5">
                                  {r.errors.join(' ')}
                                </div>
                              ) : r.note ? (
                                <div className="text-[11px] text-slate-500 truncate max-w-md mt-0.5">
                                  {r.note}
                                </div>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 text-[11px] shrink-0">
                            <div className="flex items-center gap-1">
                              <span className="text-slate-400">Sao kê:</span>
                              <span className="font-mono font-semibold text-emerald-700">
                                {r.clientSentMonths.length > 0
                                  ? `${r.clientSentMonths[0]}..${r.clientSentMonths[r.clientSentMonths.length - 1]} (${r.clientSentMonths.length}T)`
                                  : 'Chưa có'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-slate-400">Đã nhập:</span>
                              <span className="font-mono font-semibold text-blue-700">
                                {r.enteredMonths.length > 0
                                  ? `${r.enteredMonths[0]}..${r.enteredMonths[r.enteredMonths.length - 1]} (${r.enteredMonths.length}T)`
                                  : 'Chưa nhập'}
                              </span>
                            </div>
                            {r.hasLoan && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[10px]">
                                Có vay: {r.loanDocStatus === 'DU_HO_SO' ? 'Đủ' : 'Thiếu HS'}
                              </span>
                            )}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-red-800 text-sm">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Success Banner */}
          {importSummary && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <div className="font-bold text-base">Nhập dữ liệu ngân hàng thành công!</div>
                <p>
                  Đã thêm thành công <strong>{importSummary.accounts} tài khoản ngân hàng</strong> cho{' '}
                  <strong>{importSummary.companies} công ty</strong>. Đang đóng hộp thoại...
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            {parsedRows.length > 0 && (
              <span>
                Sẵn sàng nhập <strong>{validRowsCount}</strong> tài khoản ngân hàng vào hệ thống
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={handleExecuteImport}
              disabled={validRowsCount === 0 || isProcessing}
              className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-2"
            >
              {isProcessing ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Đang lưu dữ liệu vào hệ thống...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  Xác nhận nhập {validRowsCount} tài khoản ngân hàng
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
