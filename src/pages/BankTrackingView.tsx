import React, { useMemo, useState } from 'react';
import {
  Banknote,
  BookOpen,
  Check,
  Edit3,
  FileSpreadsheet,
  Landmark,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CreateBankAccountInput,
  CreateLoanAccountInput,
  useWorkspace,
} from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  BankAccount,
  Company,
  ENTITY_TYPE_LABELS,
  EntityType,
  LOAN_STATUS_LABELS,
  LoanAccount,
  LoanDocStatus,
  MONTHS_LIST,
} from '../types/models';
import { AgencyContactsModal } from '../components/AgencyContactsModal';
import { BulkImportBanksModal } from '../components/BulkImportBanksModal';
import { PageSizeOption, PaginationBar, paginateSlice } from '../components/PaginationBar';
import { StaffAssignmentFields } from '../components/StaffMultiSelect';
import { resolveBankStyle } from '../data/vietnamBanks';

interface BankTrackingViewProps {
  entityScope: EntityType;
  onInspectCompany: (company: Company) => void;
}

const BANK_COLOR_SWATCHES = [
  { colorHex: '#047857', bgTint: '#ecfdf5', label: 'Xanh lá đậm' },
  { colorHex: '#0369a1', bgTint: '#f0f9ff', label: 'Xanh dương' },
  { colorHex: '#1d4ed8', bgTint: '#eff6ff', label: 'Xanh coban' },
  { colorHex: '#be123c', bgTint: '#fff1f2', label: 'Đỏ ruby' },
  { colorHex: '#b45309', bgTint: '#fffbeb', label: 'Vàng hổ phách' },
  { colorHex: '#6d28d9', bgTint: '#f5f3ff', label: 'Tím' },
  { colorHex: '#0e7490', bgTint: '#ecfeff', label: 'Xanh ngọc' },
  { colorHex: '#c2410c', bgTint: '#fff7ed', label: 'Cam đất' },
];

const COMPANY_HEADER_THEMES = [
  {
    accentHex: '#1d4ed8',
    headerBg: 'bg-blue-50/90',
    borderClass: 'border-blue-300',
    badgeClass: 'bg-blue-700 text-white',
    metaBadgeClass: 'bg-blue-100/80 text-blue-900 border-blue-200',
  },
  {
    accentHex: '#0f766e',
    headerBg: 'bg-teal-50/90',
    borderClass: 'border-teal-300',
    badgeClass: 'bg-teal-700 text-white',
    metaBadgeClass: 'bg-teal-100/80 text-teal-900 border-teal-200',
  },
  {
    accentHex: '#4338ca',
    headerBg: 'bg-indigo-50/90',
    borderClass: 'border-indigo-300',
    badgeClass: 'bg-indigo-700 text-white',
    metaBadgeClass: 'bg-indigo-100/80 text-indigo-900 border-indigo-200',
  },
  {
    accentHex: '#047857',
    headerBg: 'bg-emerald-50/90',
    borderClass: 'border-emerald-300',
    badgeClass: 'bg-emerald-700 text-white',
    metaBadgeClass: 'bg-emerald-100/80 text-emerald-900 border-emerald-200',
  },
];

export const BankTrackingView: React.FC<BankTrackingViewProps> = ({
  entityScope,
  onInspectCompany,
}) => {
  const {
    companies,
    staff,
    agencyContacts,
    vietnamBanks,
    saveVietnamBank,
    deleteVietnamBank,
    bankAccounts,
    createBankAccount,
    updateBankAccount,
    deleteBankAccount,
    loanAccounts,
    createLoanAccount,
    updateLoanAccount,
    deleteLoanAccount,
    updateCompany,
    showToast,
  } = useWorkspace();
  const { canAdd, canEdit, canDelete } = useAuth();

  const [year, setYear] = useState(2026);
  const [search, setSearch] = useState('');
  const [loanFilter, setLoanFilter] = useState<'ALL' | 'HAS_LOAN' | 'MISSING_DOC'>('ALL');
  const [debtFilter, setDebtFilter] = useState<'ALL' | 'NOT_SENT'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);

  const [contactCompany, setContactCompany] = useState<Company | null>(null);
  const [bulkImportModalOpen, setBulkImportModalOpen] = useState(false);

  // Vietnam Banks Directory Modal
  const [vnBankModalOpen, setVnBankModalOpen] = useState(false);
  const [vnBankSearch, setVnBankSearch] = useState('');
  const [newBankShortName, setNewBankShortName] = useState('');
  const [newBankFullName, setNewBankFullName] = useState('');
  const [newBankBin, setNewBankBin] = useState('');
  const [newBankSwift, setNewBankSwift] = useState('');
  const [newBankColorIdx, setNewBankColorIdx] = useState(0);

  // Add/Edit Bank Account Modal
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<BankAccount | null>(null);
  const [quickNewBankInModal, setQuickNewBankInModal] = useState(false);
  const [quickBankFullName, setQuickBankFullName] = useState('');
  const [bankForm, setBankForm] = useState<CreateBankAccountInput>({
    companyId: '',
    bankName: '',
    bankCode: '',
    accountNumber: '',
    isClosed: false,
    year: 2026,
    clientSentMonths: [],
    enteredMonths: [],
    monthNotes: {},
    monthPerformers: {},
    responsibleStaffName: '',
    performerNames: [],
    note: '',
  });

  // Add/Edit Loan Account Modal
  const [loanAccountModalOpen, setLoanAccountModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LoanAccount | null>(null);
  const [loanAccountForm, setLoanAccountForm] = useState<CreateLoanAccountInput>({
    companyId: '',
    bankName: '',
    bankCode: '',
    contractNumber: '',
    loanPurpose: '',
    year: 2026,
    docReceivedMonths: [],
    enteredMonths: [],
    monthNotes: {},
    monthPerformers: {},
    responsibleStaffName: '',
    performerNames: [],
    docStatus: 'DU_HO_SO',
    isClosed: false,
    note: '',
  });

  // Edit Company Loan/Debt Summary Modal
  const [loanModalCompany, setLoanModalCompany] = useState<Company | null>(null);
  const [loanDraft, setLoanDraft] = useState({
    hasLoan: false,
    loanDocStatus: 'KHONG_VAY' as LoanDocStatus,
    loanNote: '',
    debtReconciliationSent: false,
    debtNote: '',
    bankReviewNote: '',
  });

  // Bank Month Cell Detail Modal (supports multi-staff performers + note + both statuses)
  const [bankCellEdit, setBankCellEdit] = useState<{
    bank: BankAccount;
    companyName: string;
    month: string;
    clientSent: boolean;
    staffEntered: boolean;
    performers: string[];
    note: string;
  } | null>(null);

  // Loan Month Cell Detail Modal
  const [loanCellEdit, setLoanCellEdit] = useState<{
    loan: LoanAccount;
    companyName: string;
    month: string;
    docReceived: boolean;
    entered: boolean;
    performers: string[];
    note: string;
  } | null>(null);

  const bankContactCountByCompany = useMemo(() => {
    const map = new Map<string, number>();
    agencyContacts.forEach((ct) => {
      if (ct.department === 'CAN_BO_NGAN_HANG') {
        map.set(ct.companyId, (map.get(ct.companyId) || 0) + 1);
      }
    });
    return map;
  }, [agencyContacts]);

  const scopedCompanies = useMemo(
    () =>
      companies.filter(
        (c) => c.entityType === entityScope && c.status !== 'HET_HOP_DONG'
      ),
    [companies, entityScope]
  );

  const banksByCompany = useMemo(() => {
    const map = new Map<string, BankAccount[]>();
    bankAccounts
      .filter((b) => b.year === year)
      .forEach((b) => {
        const list = map.get(b.companyId) || [];
        list.push(b);
        map.set(b.companyId, list);
      });
    return map;
  }, [bankAccounts, year]);

  const loansByCompany = useMemo(() => {
    const map = new Map<string, LoanAccount[]>();
    loanAccounts
      .filter((l) => l.year === year)
      .forEach((l) => {
        const list = map.get(l.companyId) || [];
        list.push(l);
        map.set(l.companyId, list);
      });
    return map;
  }, [loanAccounts, year]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedCompanies.filter((c) => {
      const compLoans = loansByCompany.get(c.id) || [];
      const hasAnyLoan = c.hasLoan || compLoans.length > 0;
      if (loanFilter === 'HAS_LOAN' && !hasAnyLoan) return false;
      if (
        loanFilter === 'MISSING_DOC' &&
        (!hasAnyLoan ||
          (c.loanDocStatus !== 'THIEU_HO_SO' &&
            !compLoans.some((l) => l.docStatus === 'THIEU_HO_SO')))
      ) {
        return false;
      }
      if (debtFilter === 'NOT_SENT' && c.debtReconciliationSent) return false;
      if (!q) return true;

      const compBanks = banksByCompany.get(c.id) || [];
      const bankMatch = compBanks.some(
        (b) =>
          b.bankName.toLowerCase().includes(q) ||
          b.accountNumber.toLowerCase().includes(q)
      );
      const loanMatch = compLoans.some(
        (l) =>
          l.bankName.toLowerCase().includes(q) ||
          l.contractNumber.toLowerCase().includes(q) ||
          l.loanPurpose.toLowerCase().includes(q)
      );
      return (
        c.name.toLowerCase().includes(q) ||
        c.internalCode.toLowerCase().includes(q) ||
        c.taxCode.toLowerCase().includes(q) ||
        bankMatch ||
        loanMatch
      );
    });
  }, [scopedCompanies, banksByCompany, loansByCompany, search, loanFilter, debtFilter]);

  const paginatedCompanies = useMemo(
    () => paginateSlice(filteredCompanies, currentPage, pageSize),
    [filteredCompanies, currentPage, pageSize]
  );

  const filteredVnBanks = useMemo(() => {
    const q = vnBankSearch.trim().toLowerCase();
    if (!q) return vietnamBanks;
    return vietnamBanks.filter(
      (b) =>
        b.shortName.toLowerCase().includes(q) ||
        b.fullName.toLowerCase().includes(q) ||
        (b.binCode || '').includes(q) ||
        (b.swiftCode || '').toLowerCase().includes(q)
    );
  }, [vietnamBanks, vnBankSearch]);

  // Open Create/Edit Bank Account Modal
  const openCreateBank = (companyId = '') => {
    const targetComp = companies.find((c) => c.id === (companyId || scopedCompanies[0]?.id));
    setEditingBank(null);
    setQuickNewBankInModal(false);
    setQuickBankFullName('');
    setBankForm({
      companyId: companyId || scopedCompanies[0]?.id || '',
      bankName: '',
      bankCode: '',
      accountNumber: '',
      isClosed: false,
      year,
      clientSentMonths: [],
      enteredMonths: [],
      monthNotes: {},
      monthPerformers: {},
      responsibleStaffName: targetComp?.assignedStaffName || '',
      performerNames: targetComp?.performerNames || [],
      note: '',
    });
    setBankModalOpen(true);
  };

  const openEditBank = (b: BankAccount) => {
    setEditingBank(b);
    setQuickNewBankInModal(false);
    setQuickBankFullName('');
    setBankForm({
      companyId: b.companyId,
      bankName: b.bankName,
      bankCode: b.bankCode || '',
      accountNumber: b.accountNumber,
      isClosed: b.isClosed,
      year: b.year,
      clientSentMonths: [...b.clientSentMonths],
      enteredMonths: [...b.enteredMonths],
      monthNotes: { ...(b.monthNotes || {}) },
      monthPerformers: { ...(b.monthPerformers || {}) },
      responsibleStaffName: b.responsibleStaffName || '',
      performerNames: [...(b.performerNames || [])],
      note: b.note,
    });
    setBankModalOpen(true);
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankForm.companyId || !bankForm.bankName.trim()) {
      showToast('Vui lòng chọn công ty và tên ngân hàng.');
      return;
    }

    // Check if bank is not in vietnamBanks catalog and quick-add was filled
    const existsInCatalog = vietnamBanks.some(
      (vb) => vb.shortName.toLowerCase() === bankForm.bankName.trim().toLowerCase()
    );
    if (!existsInCatalog && (quickNewBankInModal || quickBankFullName.trim())) {
      const swatch = BANK_COLOR_SWATCHES[vietnamBanks.length % BANK_COLOR_SWATCHES.length];
      await saveVietnamBank({
        shortName: bankForm.bankName.trim(),
        fullName: quickBankFullName.trim() || `Ngân hàng ${bankForm.bankName.trim()}`,
        colorHex: swatch.colorHex,
        bgTint: swatch.bgTint,
      });
    }

    const compName = companies.find((c) => c.id === bankForm.companyId)?.name || '';
    if (editingBank) {
      await updateBankAccount(editingBank.id, bankForm, compName);
    } else {
      await createBankAccount(bankForm, compName);
    }
    setBankModalOpen(false);
  };

  // Toggle Row 1 (Client Sent) or Row 2 (Staff Entered) directly
  const toggleBankMonthRow = async (
    bank: BankAccount,
    companyName: string,
    month: string,
    rowType: 'CLIENT_SENT' | 'STAFF_ENTERED'
  ) => {
    if (!canEdit) return;
    if (rowType === 'CLIENT_SENT') {
      const exists = bank.clientSentMonths.includes(month);
      const next = exists
        ? bank.clientSentMonths.filter((m) => m !== month)
        : [...bank.clientSentMonths, month];
      await updateBankAccount(bank.id, { clientSentMonths: next }, companyName);
    } else {
      const exists = bank.enteredMonths.includes(month);
      const nextEntered = exists
        ? bank.enteredMonths.filter((m) => m !== month)
        : [...bank.enteredMonths, month];
      const nextSent =
        !exists && !bank.clientSentMonths.includes(month)
          ? [...bank.clientSentMonths, month]
          : bank.clientSentMonths;
      await updateBankAccount(
        bank.id,
        { enteredMonths: nextEntered, clientSentMonths: nextSent },
        companyName
      );
    }
  };

  // Loan Account CRUD & 2-Row Month Toggles
  const openCreateLoanAccount = (companyId: string) => {
    const targetComp = companies.find((c) => c.id === companyId);
    setEditingLoan(null);
    setLoanAccountForm({
      companyId,
      bankName: '',
      bankCode: '',
      contractNumber: '',
      loanPurpose: '',
      year,
      docReceivedMonths: [],
      enteredMonths: [],
      monthNotes: {},
      monthPerformers: {},
      responsibleStaffName: targetComp?.assignedStaffName || '',
      performerNames: targetComp?.performerNames || [],
      docStatus: 'DU_HO_SO',
      isClosed: false,
      note: '',
    });
    setLoanAccountModalOpen(true);
  };

  const openEditLoanAccount = (loan: LoanAccount) => {
    setEditingLoan(loan);
    setLoanAccountForm({
      companyId: loan.companyId,
      bankName: loan.bankName,
      bankCode: loan.bankCode || '',
      contractNumber: loan.contractNumber,
      loanPurpose: loan.loanPurpose,
      year: loan.year,
      docReceivedMonths: [...loan.docReceivedMonths],
      enteredMonths: [...loan.enteredMonths],
      monthNotes: { ...(loan.monthNotes || {}) },
      monthPerformers: { ...(loan.monthPerformers || {}) },
      responsibleStaffName: loan.responsibleStaffName || '',
      performerNames: [...(loan.performerNames || [])],
      docStatus: loan.docStatus,
      isClosed: loan.isClosed,
      note: loan.note,
    });
    setLoanAccountModalOpen(true);
  };

  const handleSaveLoanAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanAccountForm.companyId || !loanAccountForm.bankName.trim()) {
      showToast('Vui lòng chọn ngân hàng cho vay.');
      return;
    }
    const comp = companies.find((c) => c.id === loanAccountForm.companyId);
    const compName = comp?.name || '';
    if (editingLoan) {
      await updateLoanAccount(editingLoan.id, loanAccountForm, compName);
    } else {
      await createLoanAccount(loanAccountForm, compName);
      if (comp && !comp.hasLoan) {
        await updateCompany(comp.id, {
          hasLoan: true,
          loanDocStatus: loanAccountForm.docStatus,
        });
      }
    }
    setLoanAccountModalOpen(false);
  };

  const toggleLoanMonthRow = async (
    loan: LoanAccount,
    companyName: string,
    month: string,
    rowType: 'DOC_RECEIVED' | 'ENTERED'
  ) => {
    if (!canEdit) return;
    if (rowType === 'DOC_RECEIVED') {
      const exists = loan.docReceivedMonths.includes(month);
      const next = exists
        ? loan.docReceivedMonths.filter((m) => m !== month)
        : [...loan.docReceivedMonths, month];
      await updateLoanAccount(loan.id, { docReceivedMonths: next }, companyName);
    } else {
      const exists = loan.enteredMonths.includes(month);
      const nextEntered = exists
        ? loan.enteredMonths.filter((m) => m !== month)
        : [...loan.enteredMonths, month];
      const nextDocs =
        !exists && !loan.docReceivedMonths.includes(month)
          ? [...loan.docReceivedMonths, month]
          : loan.docReceivedMonths;
      await updateLoanAccount(
        loan.id,
        { enteredMonths: nextEntered, docReceivedMonths: nextDocs },
        companyName
      );
    }
  };

  const openLoanModal = (c: Company) => {
    setLoanModalCompany(c);
    setLoanDraft({
      hasLoan: c.hasLoan,
      loanDocStatus: c.loanDocStatus,
      loanNote: c.loanNote,
      debtReconciliationSent: c.debtReconciliationSent,
      debtNote: c.debtNote,
      bankReviewNote: c.bankReviewNote,
    });
  };

  const handleSaveLoanDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanModalCompany) return;
    await updateCompany(loanModalCompany.id, {
      hasLoan: loanDraft.hasLoan,
      loanDocStatus: loanDraft.hasLoan ? loanDraft.loanDocStatus : 'KHONG_VAY',
      loanNote: loanDraft.loanNote,
      debtReconciliationSent: loanDraft.debtReconciliationSent,
      debtNote: loanDraft.debtNote,
      bankReviewNote: loanDraft.bankReviewNote,
    });
    setLoanModalCompany(null);
  };

  const handleSaveBankCellDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankCellEdit) return;
    const { bank, companyName, month, clientSent, staffEntered, performers, note } = bankCellEdit;
    const nextSent = clientSent
      ? Array.from(new Set([...bank.clientSentMonths, month]))
      : bank.clientSentMonths.filter((m) => m !== month);
    const nextEntered = staffEntered
      ? Array.from(new Set([...bank.enteredMonths, month]))
      : bank.enteredMonths.filter((m) => m !== month);
    const nextNotes = { ...(bank.monthNotes || {}) };
    if (note.trim()) nextNotes[month] = note.trim().slice(0, 120);
    else delete nextNotes[month];

    const nextPerformers = { ...(bank.monthPerformers || {}) };
    if (performers.length > 0) nextPerformers[month] = performers;
    else delete nextPerformers[month];

    await updateBankAccount(
      bank.id,
      {
        clientSentMonths: nextSent,
        enteredMonths: nextEntered,
        monthNotes: nextNotes,
        monthPerformers: nextPerformers,
      },
      companyName
    );
    setBankCellEdit(null);
  };

  const handleSaveLoanCellDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanCellEdit) return;
    const { loan, companyName, month, docReceived, entered, performers, note } = loanCellEdit;
    const nextDocs = docReceived
      ? Array.from(new Set([...loan.docReceivedMonths, month]))
      : loan.docReceivedMonths.filter((m) => m !== month);
    const nextEntered = entered
      ? Array.from(new Set([...loan.enteredMonths, month]))
      : loan.enteredMonths.filter((m) => m !== month);
    const nextNotes = { ...(loan.monthNotes || {}) };
    if (note.trim()) nextNotes[month] = note.trim().slice(0, 120);
    else delete nextNotes[month];

    const nextPerformers = { ...(loan.monthPerformers || {}) };
    if (performers.length > 0) nextPerformers[month] = performers;
    else delete nextPerformers[month];

    await updateLoanAccount(
      loan.id,
      {
        docReceivedMonths: nextDocs,
        enteredMonths: nextEntered,
        monthNotes: nextNotes,
        monthPerformers: nextPerformers,
      },
      companyName
    );
    setLoanCellEdit(null);
  };

  const handleAddVietnamBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBankShortName.trim() || !newBankFullName.trim()) {
      showToast('Vui lòng nhập đủ tên viết tắt và tên đầy đủ của ngân hàng.');
      return;
    }
    const swatch = BANK_COLOR_SWATCHES[newBankColorIdx] || BANK_COLOR_SWATCHES[0];
    await saveVietnamBank({
      shortName: newBankShortName.trim(),
      fullName: newBankFullName.trim(),
      binCode: newBankBin.trim(),
      swiftCode: newBankSwift.trim().toUpperCase(),
      colorHex: swatch.colorHex,
      bgTint: swatch.bgTint,
    });
    setNewBankShortName('');
    setNewBankFullName('');
    setNewBankBin('');
    setNewBankSwift('');
  };

  return (
    <div className="space-y-4">
      {/* Filter & Actions Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <select
              value={year}
              onChange={(e) => {
                setYear(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-sm font-bold border border-slate-300 rounded-lg bg-white text-slate-900"
            >
              {[2024, 2025, 2026, 2027].map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm công ty, ngân hàng, số TK, số HĐ vay..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'HAS_LOAN', label: 'Có khoản vay' },
                { id: 'MISSING_DOC', label: 'Thiếu HS vay' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setLoanFilter(opt.id as typeof loanFilter);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                    loanFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setDebtFilter(debtFilter === 'ALL' ? 'NOT_SENT' : 'ALL');
                setCurrentPage(1);
              }}
              className={`px-3 py-2 text-sm font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                debtFilter === 'NOT_SENT'
                  ? 'bg-amber-600 text-white border-amber-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {debtFilter === 'NOT_SENT' ? 'Đang lọc: Chưa gửi ĐCCN' : 'Lọc chưa gửi đối chiếu CN'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVnBankModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-indigo-600" />
              Danh mục NH Việt Nam ({vietnamBanks.length})
            </button>
            {canAdd && (
              <button
                type="button"
                onClick={() => setBulkImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Nhập Excel NH
              </button>
            )}
            {canAdd && (
              <button
                type="button"
                onClick={() => openCreateBank()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Thêm tài khoản NH
              </button>
            )}
          </div>
        </div>

        {/* Visual Legend for 2-Row Tracking */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-sm text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-semibold text-slate-800">Quy ước 2 dòng mỗi ngân hàng / khoản vay:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-300 text-xs font-bold">
                Dòng 1: Đã nhận
              </span>
              Bấm ô tháng để tích tháng khách đã gửi sao kê / chứng từ vay
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-xs font-bold">
                Dòng 2: Đã nhập
              </span>
              Bấm ô tháng để tích tháng nhân viên đã nhập vào phần mềm
            </span>
          </div>
          <span className="text-slate-500 text-xs">
            Nhấp đúp ô tháng để chọn nhiều nhân viên nhập & ghi chú chi tiết
          </span>
        </div>
      </div>

      {/* Company-Grouped Bank & Loan Tracking List */}
      <div className="space-y-5">
        {paginatedCompanies.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-base text-slate-500">
            Không có đơn vị nào phù hợp bộ lọc theo dõi ngân hàng / khoản vay.
          </div>
        ) : (
          paginatedCompanies.map((comp, compIdx) => {
            const banks = banksByCompany.get(comp.id) || [];
            const loans = loansByCompany.get(comp.id) || [];
            const banksWithClientSent = banks.filter((b) => b.clientSentMonths.length > 0).length;
            const theme = COMPANY_HEADER_THEMES[compIdx % COMPANY_HEADER_THEMES.length];

            return (
              <div
                key={comp.id}
                style={{ borderLeft: `6px solid ${theme.accentHex}` }}
                className={`bg-white border ${theme.borderClass} rounded-xl overflow-hidden shadow-xs`}
              >
                {/* Prominent Color-Coded Company Header */}
                <div className={`px-4 py-3 ${theme.headerBg} border-b ${theme.borderClass}`}>
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0">
                      <span
                        className={`px-2.5 py-1 rounded-md text-sm font-bold tracking-wide tabular-nums shrink-0 shadow-xs ${theme.badgeClass}`}
                      >
                        {comp.internalCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectCompany(comp)}
                        className="text-xl sm:text-2xl font-bold text-slate-950 hover:text-blue-800 text-left leading-tight cursor-pointer"
                      >
                        {comp.name}
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {comp.taxCode && (
                          <span className="px-2 py-0.5 rounded bg-white/90 border border-slate-300 text-xs font-semibold text-slate-700 tabular-nums">
                            MST: {comp.taxCode}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded border text-xs font-bold tabular-nums ${theme.metaBadgeClass}`}
                        >
                          {banks.length} TK NH · {banksWithClientSent} có sao kê
                        </span>
                        {loans.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold tabular-nums">
                            {loans.length} khoản vay
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setContactCompany(comp)}
                        title="Cán bộ ngân hàng & Đầu mối liên hệ"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-indigo-800 bg-white hover:bg-indigo-50 border border-indigo-300 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Cán bộ NH</span>
                        {(bankContactCountByCompany.get(comp.id) || 0) > 0 && (
                          <span className="font-bold tabular-nums">
                            ({bankContactCountByCompany.get(comp.id)})
                          </span>
                        )}
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openLoanModal(comp)}
                          className="px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          Vay &amp; ĐCCN
                        </button>
                      )}
                      {canAdd && (
                        <button
                          type="button"
                          onClick={() => openCreateLoanAccount(comp.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          <Banknote className="w-4 h-4" /> + Khoản vay
                        </button>
                      )}
                      {canAdd && (
                        <button
                          type="button"
                          onClick={() => openCreateBank(comp.id)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs sm:text-sm font-bold rounded-md whitespace-nowrap cursor-pointer shadow-xs ${theme.badgeClass}`}
                        >
                          <Plus className="w-4 h-4" /> Thêm TK NH
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Compact Status, Assignment & Notes Bar */}
                <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                  <div className="inline-flex items-center gap-1.5">
                    <span className="text-slate-600 font-medium">Phụ trách:</span>
                    {canEdit ? (
                      <select
                        value={comp.assignedStaffId || ''}
                        onChange={(e) => {
                          const picked = staff.find((s) => s.id === e.target.value);
                          updateCompany(comp.id, {
                            assignedStaffId: e.target.value,
                            assignedStaffName: picked ? picked.shortName : '',
                          });
                        }}
                        className="px-2 py-0.5 text-sm border border-slate-300 rounded bg-white text-slate-900 font-bold"
                      >
                        <option value="">-- Chưa chọn --</option>
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.shortName}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-bold text-slate-900">
                        {comp.assignedStaffName || '—'}
                      </span>
                    )}
                  </div>

                  {(comp.performerNames || []).length > 0 && (
                    <div className="inline-flex items-center gap-1 text-slate-700">
                      <Users className="w-3.5 h-3.5 text-slate-500" />
                      <span>Thực hiện:</span>
                      <strong className="text-slate-900">
                        {comp.performerNames?.join(', ')}
                      </strong>
                    </div>
                  )}

                  <span className="text-slate-300 hidden sm:inline">|</span>

                  <div className="inline-flex flex-wrap items-center gap-2">
                    <label
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        canEdit ? 'cursor-pointer' : 'cursor-default'
                      } ${comp.hasLoan ? 'text-slate-900' : 'text-slate-600'}`}
                    >
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={comp.hasLoan}
                        onChange={(e) =>
                          updateCompany(comp.id, {
                            hasLoan: e.target.checked,
                            loanDocStatus: e.target.checked ? 'THIEU_HO_SO' : 'KHONG_VAY',
                          })
                        }
                        className="rounded border-slate-300 text-blue-700 w-4 h-4"
                      />
                      <span>Có khoản vay</span>
                    </label>
                    {comp.hasLoan &&
                      (canEdit ? (
                        <select
                          value={comp.loanDocStatus}
                          onChange={(e) =>
                            updateCompany(comp.id, {
                              loanDocStatus: e.target.value as LoanDocStatus,
                            })
                          }
                          className={`px-2 py-0.5 text-xs font-bold border rounded bg-white ${
                            comp.loanDocStatus === 'THIEU_HO_SO'
                              ? 'border-red-300 text-red-700'
                              : 'border-emerald-300 text-emerald-700'
                          }`}
                        >
                          <option value="DU_HO_SO">Đủ hồ sơ vay</option>
                          <option value="THIEU_HO_SO">Thiếu hồ sơ vay</option>
                        </select>
                      ) : (
                        <span
                          className={
                            comp.loanDocStatus === 'THIEU_HO_SO'
                              ? 'text-red-600 font-bold text-xs'
                              : 'text-emerald-700 font-bold text-xs'
                          }
                        >
                          ({LOAN_STATUS_LABELS[comp.loanDocStatus]})
                        </span>
                      ))}
                    {comp.hasLoan && loans.length === 0 && canAdd && (
                      <button
                        type="button"
                        onClick={() => openCreateLoanAccount(comp.id)}
                        className="px-2 py-0.5 text-xs font-bold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded cursor-pointer"
                      >
                        + Khai báo chi tiết vay
                      </button>
                    )}
                  </div>

                  <span className="text-slate-300 hidden sm:inline">|</span>

                  <label
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-xs font-bold ${
                      canEdit ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      comp.debtReconciliationSent
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={comp.debtReconciliationSent}
                      onChange={(e) =>
                        updateCompany(comp.id, {
                          debtReconciliationSent: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-emerald-600 w-3.5 h-3.5"
                    />
                    <span>
                      {comp.debtReconciliationSent ? 'Đã gửi ĐCCN' : 'Chưa gửi ĐCCN'}
                    </span>
                  </label>

                  {(comp.loanNote || comp.debtNote || comp.bankReviewNote) && (
                    <div className="w-full pt-1 border-t border-slate-200/70 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700">
                      {comp.loanNote && (
                        <span>
                          <strong className="text-amber-900">HS vay:</strong> {comp.loanNote}
                        </span>
                      )}
                      {comp.debtNote && (
                        <span>
                          <strong className="text-emerald-900">ĐCCN:</strong> {comp.debtNote}
                        </span>
                      )}
                      {comp.bankReviewNote && (
                        <span>
                          <strong className="text-blue-800">Lưu ý sao kê:</strong> {comp.bankReviewNote}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Bank Accounts Table: 2 DISTINCT ROWS PER BANK ACCOUNT */}
                {banks.length === 0 ? (
                  <div className="px-4 py-3 text-sm text-slate-500 flex items-center justify-between bg-white">
                    <span className="inline-flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-slate-400" />
                      Chưa khai báo tài khoản ngân hàng cho năm {year}.
                    </span>
                    {canAdd && (
                      <button
                        type="button"
                        onClick={() => openCreateBank(comp.id)}
                        className="text-xs font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        + Thêm tài khoản đầu tiên
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto bg-white">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead className="bg-slate-100/80 text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2 font-bold min-w-[215px] border-r border-slate-200">
                            Ngân hàng / Số TK
                          </th>
                          <th className="px-2.5 py-2 font-bold min-w-[140px] border-r border-slate-200">
                            Tiến độ (2 dòng)
                          </th>
                          {MONTHS_LIST.map((m) => (
                            <th key={m} className="px-1 py-2 font-bold text-center w-11">
                              {m}
                            </th>
                          ))}
                          <th className="px-3 py-2 font-bold min-w-[155px] border-l border-slate-200">
                            Ghi chú &amp; Sửa
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {banks.map((b, bIdx) => {
                          const bankStyle = resolveBankStyle(b.bankName, vietnamBanks);
                          const displayBankName = bankStyle.shortName || b.bankName;
                          const rowBg = b.isClosed ? '#fff1f2' : '#ffffff';
                          return (
                            <React.Fragment key={b.id}>
                              {/* ROW 1: Client Sent Bank Statements */}
                              <tr
                                style={{ backgroundColor: rowBg }}
                                className={bIdx > 0 ? 'border-t-2 border-slate-200' : 'border-t border-slate-200'}
                              >
                                <td
                                  rowSpan={2}
                                  style={{
                                    borderLeft: `5px solid ${bankStyle.colorHex}`,
                                    backgroundColor: b.isClosed ? '#fff1f2' : bankStyle.bgTint,
                                  }}
                                  className="px-3 py-2 align-top border-r border-slate-200"
                                >
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      style={{
                                        backgroundColor: bankStyle.colorHex,
                                        color: '#ffffff',
                                      }}
                                      className="px-2 py-0.5 rounded font-bold text-sm shadow-2xs"
                                    >
                                      {displayBankName}
                                    </span>
                                    {displayBankName.toLowerCase() !== b.bankName.trim().toLowerCase() && (
                                      <span className="text-[11px] text-slate-500">
                                        ({b.bankName})
                                      </span>
                                    )}
                                    {b.isClosed && (
                                      <span className="text-red-700 font-bold text-xs">
                                        (Đã đóng TK)
                                      </span>
                                    )}
                                  </div>
                                  {bankStyle.fullName && (
                                    <div className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                                      {bankStyle.fullName}
                                    </div>
                                  )}
                                  <div className="font-bold text-slate-900 mt-1 tabular-nums text-sm">
                                    STK: {b.accountNumber || '—'}
                                  </div>
                                  {(b.responsibleStaffName || (b.performerNames || []).length > 0) && (
                                    <div className="text-xs text-slate-700 mt-1 flex flex-wrap gap-x-2">
                                      {b.responsibleStaffName && (
                                        <span>
                                          PT: <strong>{b.responsibleStaffName}</strong>
                                        </span>
                                      )}
                                      {(b.performerNames || []).length > 0 && (
                                        <span>
                                          TH: <strong>{b.performerNames?.join(', ')}</strong>
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </td>

                                <td className="px-2.5 py-1.5 border-r border-slate-200 border-b border-slate-100 bg-blue-50/40">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold text-blue-800 text-xs sm:text-sm">
                                      1. Đã nhận SK
                                    </span>
                                    <span className="font-bold text-blue-700 tabular-nums text-xs">
                                      {b.clientSentMonths.length}/12
                                    </span>
                                  </div>
                                </td>

                                {MONTHS_LIST.map((m) => {
                                  const sent = b.clientSentMonths.includes(m);
                                  const mNote = b.monthNotes?.[m] || '';
                                  return (
                                    <td
                                      key={`${b.id}-sent-${m}`}
                                      className="px-0.5 py-1.5 text-center border-b border-slate-100"
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleBankMonthRow(b, comp.name, m, 'CLIENT_SENT')
                                        }
                                        onDoubleClick={() => {
                                          if (!canEdit) return;
                                          setBankCellEdit({
                                            bank: b,
                                            companyName: comp.name,
                                            month: m,
                                            clientSent: sent,
                                            staffEntered: b.enteredMonths.includes(m),
                                            performers: [...(b.monthPerformers?.[m] || [])],
                                            note: mNote,
                                          });
                                        }}
                                        title={`Đã nhận sao kê ${m}${mNote ? ` — ${mNote}` : ''}`}
                                        className={`w-9 h-7 rounded border text-xs font-bold inline-flex items-center justify-center transition-colors ${
                                          sent
                                            ? 'bg-blue-600 text-white border-blue-700'
                                            : 'bg-white text-slate-300 border-slate-300 hover:border-blue-500 hover:text-blue-500'
                                        } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                                      >
                                        {sent ? <Check className="w-4 h-4 stroke-[2.75]" /> : '—'}
                                      </button>
                                    </td>
                                  );
                                })}

                                <td
                                  rowSpan={2}
                                  className="px-3 py-2 align-top border-l border-slate-200 bg-slate-50/30"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="text-xs sm:text-sm text-slate-700 flex-1">
                                      {b.note || <span className="text-slate-400">—</span>}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {canEdit && (
                                        <button
                                          type="button"
                                          onClick={() => openEditBank(b)}
                                          className="p-1 text-slate-600 hover:text-blue-700 rounded border border-transparent hover:border-slate-300 cursor-pointer"
                                          title="Sửa tài khoản"
                                        >
                                          <Edit3 className="w-4 h-4" />
                                        </button>
                                      )}
                                      {canDelete && (
                                        <button
                                          type="button"
                                          onClick={() => deleteBankAccount(b.id, comp.name)}
                                          className="p-1 text-slate-500 hover:text-red-600 rounded border border-transparent hover:border-red-200 cursor-pointer"
                                          title="Xóa tài khoản"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>

                              {/* ROW 2: Entered into Software */}
                              <tr style={{ backgroundColor: rowBg }}>
                                <td className="px-2.5 py-1.5 border-r border-slate-200 bg-emerald-50/40">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold text-emerald-800 text-xs sm:text-sm">
                                      2. Đã nhập PM
                                    </span>
                                    <span className="font-bold text-emerald-700 tabular-nums text-xs">
                                      {b.enteredMonths.length}/12
                                    </span>
                                  </div>
                                </td>

                                {MONTHS_LIST.map((m) => {
                                  const entered = b.enteredMonths.includes(m);
                                  const mNote = b.monthNotes?.[m] || '';
                                  const mPerf = b.monthPerformers?.[m] || [];
                                  return (
                                    <td key={`${b.id}-ent-${m}`} className="px-0.5 py-1.5 text-center">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleBankMonthRow(b, comp.name, m, 'STAFF_ENTERED')
                                        }
                                        onDoubleClick={() => {
                                          if (!canEdit) return;
                                          setBankCellEdit({
                                            bank: b,
                                            companyName: comp.name,
                                            month: m,
                                            clientSent: b.clientSentMonths.includes(m),
                                            staffEntered: entered,
                                            performers: [...mPerf],
                                            note: mNote,
                                          });
                                        }}
                                        title={`Đã nhập PM ${m}${
                                          mPerf.length ? ` (${mPerf.join(', ')})` : ''
                                        }${mNote ? ` — ${mNote}` : ''}`}
                                        className={`w-9 h-7 rounded border text-xs font-bold inline-flex flex-col items-center justify-center leading-none transition-colors ${
                                          entered
                                            ? 'bg-emerald-600 text-white border-emerald-700'
                                            : 'bg-white text-slate-300 border-slate-300 hover:border-emerald-500 hover:text-emerald-600'
                                        } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                                      >
                                        {entered ? (
                                          <Check className="w-4 h-4 stroke-[2.75]" />
                                        ) : (
                                          <span>—</span>
                                        )}
                                        {mPerf.length > 0 && (
                                          <span className="text-[10px] truncate max-w-[34px] leading-tight">
                                            {mPerf[0]}
                                          </span>
                                        )}
                                      </button>
                                    </td>
                                  );
                                })}
                              </tr>
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* LOAN ACCOUNTS SECTION: ONLY EXPANDS WHEN COMPANY HAS DECLARED LOANS */}
                {loans.length > 0 && (
                  <div className="border-t-2 border-amber-300 bg-amber-50/40">
                    <div className="px-4 py-2 flex items-center justify-between border-b border-amber-200 bg-amber-100/70">
                      <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                        <Banknote className="w-4 h-4 text-amber-700" />
                        <span>
                          Khoản vay ngân hàng ({loans.length} khoản vay — 2 dòng theo dõi)
                        </span>
                      </div>
                      {canAdd && (
                        <button
                          type="button"
                          onClick={() => openCreateLoanAccount(comp.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-amber-900 bg-white hover:bg-amber-50 border border-amber-300 rounded-md cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Thêm khoản vay
                        </button>
                      )}
                    </div>
                    <div className="overflow-x-auto bg-white">
                        <table className="w-full text-sm text-left border-collapse">
                          <thead className="bg-amber-50 text-amber-950 border-b border-amber-200">
                            <tr>
                              <th className="px-3 py-2 font-bold min-w-[210px] border-r border-amber-200">
                                NH cho vay / Số HĐ vay
                              </th>
                              <th className="px-2.5 py-2 font-bold min-w-[145px] border-r border-amber-200">
                                Dòng theo dõi vay
                              </th>
                              {MONTHS_LIST.map((m) => (
                                <th key={m} className="px-1 py-2 font-bold text-center w-12">
                                  {m}
                                </th>
                              ))}
                              <th className="px-3 py-2 font-bold min-w-[150px] border-l border-amber-200">
                                Ghi chú khoản vay
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {loans.map((l) => {
                              const bankStyle = resolveBankStyle(l.bankName, vietnamBanks);
                              return (
                                <React.Fragment key={l.id}>
                                  {/* Loan Row 1: Doc received months */}
                                  <tr
                                    style={{ backgroundColor: bankStyle.bgTint }}
                                    className="border-t border-amber-200"
                                  >
                                    <td
                                      rowSpan={2}
                                      style={{ borderLeft: `5px solid ${bankStyle.colorHex}` }}
                                      className="px-3 py-2 align-top border-r border-amber-200 bg-white/80"
                                    >
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span
                                          style={{
                                            backgroundColor: bankStyle.colorHex,
                                            color: '#ffffff',
                                          }}
                                          className="px-2 py-0.5 rounded font-bold text-sm"
                                        >
                                          {l.bankName}
                                        </span>
                                        <span
                                          className={`text-xs font-bold ${
                                            l.docStatus === 'THIEU_HO_SO'
                                              ? 'text-red-700'
                                              : 'text-emerald-700'
                                          }`}
                                        >
                                          ({LOAN_STATUS_LABELS[l.docStatus]})
                                        </span>
                                      </div>
                                      <div className="font-bold text-slate-900 mt-1">
                                        HĐ vay: {l.contractNumber || 'Chưa ghi số HĐ'}
                                      </div>
                                      {l.loanPurpose && (
                                        <div className="text-xs text-slate-600 mt-0.5">
                                          {l.loanPurpose}
                                        </div>
                                      )}
                                      {(l.responsibleStaffName || (l.performerNames || []).length > 0) && (
                                        <div className="text-xs text-slate-600 mt-1">
                                          {l.responsibleStaffName && (
                                            <span>
                                              Phụ trách: <strong>{l.responsibleStaffName}</strong> ·{' '}
                                            </span>
                                          )}
                                          {(l.performerNames || []).length > 0 && (
                                            <span>
                                              Thực hiện: <strong>{l.performerNames?.join(', ')}</strong>
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </td>

                                    <td className="px-2.5 py-2 border-r border-amber-200 border-b border-amber-200/70">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-bold text-amber-900">
                                          1. Đã nhận HS vay
                                        </span>
                                        <span className="font-bold text-amber-800 tabular-nums">
                                          {l.docReceivedMonths.length}/12
                                        </span>
                                      </div>
                                    </td>

                                    {MONTHS_LIST.map((m) => {
                                      const rec = l.docReceivedMonths.includes(m);
                                      return (
                                        <td
                                          key={`${l.id}-doc-${m}`}
                                          className="px-1 py-1.5 text-center border-b border-amber-200/70"
                                        >
                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleLoanMonthRow(l, comp.name, m, 'DOC_RECEIVED')
                                            }
                                            onDoubleClick={() => {
                                              if (!canEdit) return;
                                              setLoanCellEdit({
                                                loan: l,
                                                companyName: comp.name,
                                                month: m,
                                                docReceived: rec,
                                                entered: l.enteredMonths.includes(m),
                                                performers: [...(l.monthPerformers?.[m] || [])],
                                                note: l.monthNotes?.[m] || '',
                                              });
                                            }}
                                            className={`w-10 h-7 rounded border text-xs font-bold inline-flex items-center justify-center ${
                                              rec
                                                ? 'bg-amber-600 text-white border-amber-700'
                                                : 'bg-white text-slate-400 border-slate-300 hover:border-amber-500'
                                            } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                                          >
                                            {rec ? <Check className="w-4 h-4 stroke-[2.75]" /> : '—'}
                                          </button>
                                        </td>
                                      );
                                    })}

                                    <td
                                      rowSpan={2}
                                      className="px-3 py-2 align-top border-l border-amber-200 bg-white/70"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="text-sm text-slate-700 flex-1">
                                          {l.note || '—'}
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          {canEdit && (
                                            <button
                                              type="button"
                                              onClick={() => openEditLoanAccount(l)}
                                              className="p-1 text-slate-600 hover:text-blue-700 rounded"
                                              title="Sửa khoản vay"
                                            >
                                              <Edit3 className="w-4 h-4" />
                                            </button>
                                          )}
                                          {canDelete && (
                                            <button
                                              type="button"
                                              onClick={() => deleteLoanAccount(l.id, comp.name)}
                                              className="p-1 text-slate-500 hover:text-red-600 rounded"
                                              title="Xóa khoản vay"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </td>
                                  </tr>

                                  {/* Loan Row 2: Entered into accounting software */}
                                  <tr style={{ backgroundColor: bankStyle.bgTint }}>
                                    <td className="px-2.5 py-2 border-r border-amber-200">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-bold text-emerald-800">
                                          2. Đã hạch toán PM
                                        </span>
                                        <span className="font-bold text-emerald-700 tabular-nums">
                                          {l.enteredMonths.length}/12
                                        </span>
                                      </div>
                                    </td>

                                    {MONTHS_LIST.map((m) => {
                                      const ent = l.enteredMonths.includes(m);
                                      const mPerf = l.monthPerformers?.[m] || [];
                                      return (
                                        <td key={`${l.id}-ent-${m}`} className="px-1 py-1.5 text-center">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleLoanMonthRow(l, comp.name, m, 'ENTERED')
                                            }
                                            onDoubleClick={() => {
                                              if (!canEdit) return;
                                              setLoanCellEdit({
                                                loan: l,
                                                companyName: comp.name,
                                                month: m,
                                                docReceived: l.docReceivedMonths.includes(m),
                                                entered: ent,
                                                performers: [...mPerf],
                                                note: l.monthNotes?.[m] || '',
                                              });
                                            }}
                                            className={`w-10 h-7 rounded border text-xs font-bold inline-flex flex-col items-center justify-center leading-none ${
                                              ent
                                                ? 'bg-emerald-600 text-white border-emerald-700'
                                                : 'bg-white text-slate-400 border-slate-300 hover:border-emerald-500'
                                            } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
                                          >
                                            {ent ? (
                                              <Check className="w-4 h-4 stroke-[2.75]" />
                                            ) : (
                                              <span>—</span>
                                            )}
                                            {mPerf.length > 0 && (
                                              <span className="text-[10px] truncate max-w-[36px]">
                                                {mPerf[0]}
                                              </span>
                                            )}
                                          </button>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <PaginationBar
            totalItems={filteredCompanies.length}
            currentPage={currentPage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemLabel="đơn vị"
          />
        </div>
      </div>

      {/* Vietnam Banks Directory & Quick Add Modal */}
      {vnBankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setVnBankModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Danh mục các Ngân hàng tại Việt Nam ({vietnamBanks.length} ngân hàng)
                </h3>
                <p className="text-sm text-slate-600">
                  Tên đầy đủ, tên viết tắt, mã BIN/SWIFT và màu sắc phân biệt riêng cho từng ngân hàng.
                </p>
              </div>
              <button type="button" onClick={() => setVnBankModalOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {canAdd && (
                <form
                  onSubmit={handleAddVietnamBank}
                  className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3"
                >
                  <div className="text-sm font-bold text-blue-950">
                    Thêm ngân hàng mới nếu chưa có trong danh mục
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                    <input
                      type="text"
                      required
                      placeholder="Tên viết tắt * (VD: Vietcombank)"
                      value={newBankShortName}
                      onChange={(e) => setNewBankShortName(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Tên đầy đủ * (VD: Ngân hàng TMCP...)"
                      value={newBankFullName}
                      onChange={(e) => setNewBankFullName(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-lg bg-white sm:col-span-2"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Mã BIN"
                        value={newBankBin}
                        onChange={(e) => setNewBankBin(e.target.value)}
                        className="w-1/2 px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                      />
                      <input
                        type="text"
                        placeholder="SWIFT"
                        value={newBankSwift}
                        onChange={(e) => setNewBankSwift(e.target.value)}
                        className="w-1/2 px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-700">Màu nhận diện:</span>
                      {BANK_COLOR_SWATCHES.map((sw, idx) => (
                        <button
                          key={sw.colorHex}
                          type="button"
                          onClick={() => setNewBankColorIdx(idx)}
                          style={{ backgroundColor: sw.colorHex }}
                          className={`w-6 h-6 rounded-md border-2 ${
                            newBankColorIdx === idx
                              ? 'border-slate-900 scale-110'
                              : 'border-white'
                          }`}
                          title={sw.label}
                        />
                      ))}
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                    >
                      <Plus className="w-4 h-4" /> Thêm vào danh mục
                    </button>
                  </div>
                </form>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={vnBankSearch}
                  onChange={(e) => setVnBankSearch(e.target.value)}
                  placeholder="Tìm kiếm tên viết tắt, tên đầy đủ, mã BIN hoặc SWIFT..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Tên viết tắt</th>
                      <th className="px-3 py-2.5 font-bold">Tên đầy đủ Ngân hàng</th>
                      <th className="px-3 py-2.5 font-bold">Mã BIN</th>
                      <th className="px-3 py-2.5 font-bold">SWIFT</th>
                      <th className="px-3 py-2.5 text-right font-bold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredVnBanks.map((vb) => (
                      <tr key={vb.id} style={{ backgroundColor: vb.bgTint }}>
                        <td className="px-3 py-2.5">
                          <span
                            style={{ backgroundColor: vb.colorHex, color: '#ffffff' }}
                            className="px-2.5 py-0.5 rounded font-bold text-sm"
                          >
                            {vb.shortName}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{vb.fullName}</td>
                        <td className="px-3 py-2.5 tabular-nums text-slate-700">
                          {vb.binCode || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{vb.swiftCode || '—'}</td>
                        <td className="px-3 py-2.5 text-right">
                          {vb.isCustom && canDelete ? (
                            <button
                              type="button"
                              onClick={() => deleteVietnamBank(vb.id)}
                              className="p-1 text-red-600 hover:bg-red-50 rounded"
                              title="Xóa ngân hàng tự thêm"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Chuẩn VN</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Bank Account Modal */}
      {bankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setBankModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingBank ? 'Sửa tài khoản ngân hàng' : 'Thêm tài khoản ngân hàng'}
              </h3>
              <button type="button" onClick={() => setBankModalOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveBank} className="space-y-4 text-sm">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {ENTITY_TYPE_LABELS[entityScope]} *
                </label>
                <select
                  required
                  disabled={Boolean(editingBank)}
                  value={bankForm.companyId}
                  onChange={(e) => setBankForm({ ...bankForm, companyId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                >
                  <option value="">-- Chọn {ENTITY_TYPE_LABELS[entityScope]} --</option>
                  {scopedCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.internalCode} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-slate-700">
                    Ngân hàng mở tài khoản *
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickNewBankInModal(!quickNewBankInModal)}
                    className="text-xs font-bold text-blue-700 hover:underline"
                  >
                    {quickNewBankInModal ? 'Chọn từ danh sách' : '+ Ngân hàng chưa có? Thêm mới'}
                  </button>
                </div>

                {!quickNewBankInModal ? (
                  <select
                    value={bankForm.bankName}
                    onChange={(e) => {
                      const picked = vietnamBanks.find((v) => v.shortName === e.target.value);
                      setBankForm({
                        ...bankForm,
                        bankName: e.target.value,
                        bankCode: picked?.swiftCode || picked?.binCode || '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="">-- Chọn ngân hàng Việt Nam --</option>
                    {vietnamBanks.map((vb) => (
                      <option key={vb.id} value={vb.shortName}>
                        {vb.shortName} — {vb.fullName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <input
                      type="text"
                      required
                      placeholder="Tên viết tắt * (VD: Cake)"
                      value={bankForm.bankName}
                      onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Tên đầy đủ ngân hàng"
                      value={quickBankFullName}
                      onChange={(e) => setQuickBankFullName(e.target.value)}
                      className="px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Số tài khoản
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={bankForm.accountNumber}
                  onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
                />
              </div>

              <StaffAssignmentFields
                staff={staff}
                responsibleName={bankForm.responsibleStaffName || ''}
                performerNames={bankForm.performerNames || []}
                onChangeResponsible={(name) =>
                  setBankForm({ ...bankForm, responsibleStaffName: name })
                }
                onChangePerformers={(names) =>
                  setBankForm({ ...bankForm, performerNames: names })
                }
                compact
              />

              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bankForm.isClosed}
                  onChange={(e) => setBankForm({ ...bankForm, isClosed: e.target.checked })}
                  className="rounded border-slate-300 w-4 h-4"
                />
                Tài khoản này đã tất toán / đóng tài khoản
              </label>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">Ghi chú</label>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="Ghi chú số dư, đóng TK..."
                  value={bankForm.note}
                  onChange={(e) => setBankForm({ ...bankForm, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBankModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Lưu tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Loan Account Modal */}
      {loanAccountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setLoanAccountModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingLoan ? 'Sửa thông tin khoản vay' : 'Thêm khoản vay ngân hàng (2 dòng theo dõi)'}
              </h3>
              <button type="button" onClick={() => setLoanAccountModalOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveLoanAccount} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Ngân hàng cho vay *
                  </label>
                  <select
                    required
                    value={loanAccountForm.bankName}
                    onChange={(e) =>
                      setLoanAccountForm({ ...loanAccountForm, bankName: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="">-- Chọn ngân hàng --</option>
                    {vietnamBanks.map((vb) => (
                      <option key={vb.id} value={vb.shortName}>
                        {vb.shortName} — {vb.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Số hợp đồng tín dụng / Khế ước
                  </label>
                  <input
                    type="text"
                    placeholder="VD: HDTD-01/2026"
                    value={loanAccountForm.contractNumber}
                    onChange={(e) =>
                      setLoanAccountForm({ ...loanAccountForm, contractNumber: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Mục đích / Hạn mức vay
                  </label>
                  <input
                    type="text"
                    placeholder="VD: Vốn lưu động 5 tỷ"
                    value={loanAccountForm.loanPurpose}
                    onChange={(e) =>
                      setLoanAccountForm({ ...loanAccountForm, loanPurpose: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Tình trạng hồ sơ vay
                  </label>
                  <select
                    value={loanAccountForm.docStatus}
                    onChange={(e) =>
                      setLoanAccountForm({
                        ...loanAccountForm,
                        docStatus: e.target.value as LoanDocStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="DU_HO_SO">Đủ hồ sơ vay</option>
                    <option value="THIEU_HO_SO">Thiếu hồ sơ vay</option>
                  </select>
                </div>
              </div>

              <StaffAssignmentFields
                staff={staff}
                responsibleName={loanAccountForm.responsibleStaffName || ''}
                performerNames={loanAccountForm.performerNames || []}
                onChangeResponsible={(name) =>
                  setLoanAccountForm({ ...loanAccountForm, responsibleStaffName: name })
                }
                onChangePerformers={(names) =>
                  setLoanAccountForm({ ...loanAccountForm, performerNames: names })
                }
                compact
              />

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Ghi chú khoản vay
                </label>
                <input
                  type="text"
                  value={loanAccountForm.note}
                  onChange={(e) => setLoanAccountForm({ ...loanAccountForm, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLoanAccountModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-amber-700 hover:bg-amber-800 rounded-lg"
                >
                  Lưu khoản vay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Company Loan & Debt Reconciliation Modal */}
      {loanModalCompany && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setLoanModalCompany(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Hồ sơ vay & Đối chiếu công nợ — {loanModalCompany.internalCode}
              </h3>
              <button type="button" onClick={() => setLoanModalCompany(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveLoanDebt} className="space-y-4 text-sm">
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={loanDraft.hasLoan}
                    onChange={(e) =>
                      setLoanDraft({
                        ...loanDraft,
                        hasLoan: e.target.checked,
                        loanDocStatus: e.target.checked ? 'THIEU_HO_SO' : 'KHONG_VAY',
                      })
                    }
                    className="rounded border-slate-300 w-4 h-4"
                  />
                  Công ty có khoản vay ngân hàng
                </label>
                {loanDraft.hasLoan && (
                  <select
                    value={loanDraft.loanDocStatus}
                    onChange={(e) =>
                      setLoanDraft({
                        ...loanDraft,
                        loanDocStatus: e.target.value as LoanDocStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="DU_HO_SO">Đủ hồ sơ vay</option>
                    <option value="THIEU_HO_SO">Thiếu hồ sơ vay</option>
                  </select>
                )}
                <input
                  type="text"
                  maxLength={500}
                  placeholder="Ghi chú chi tiết khoản vay..."
                  value={loanDraft.loanNote}
                  onChange={(e) => setLoanDraft({ ...loanDraft, loanNote: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={loanDraft.debtReconciliationSent}
                    onChange={(e) =>
                      setLoanDraft({ ...loanDraft, debtReconciliationSent: e.target.checked })
                    }
                    className="rounded border-slate-300 w-4 h-4"
                  />
                  Đã gửi đối chiếu công nợ cho khách hàng
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  placeholder="Ghi chú đối chiếu công nợ..."
                  value={loanDraft.debtNote}
                  onChange={(e) => setLoanDraft({ ...loanDraft, debtNote: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-semibold text-slate-700">
                  Ghi chú kiểm tra sao kê ngân hàng
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={loanDraft.bankReviewNote}
                  onChange={(e) => setLoanDraft({ ...loanDraft, bankReviewNote: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLoanModalCompany(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Lưu cập nhật
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bank Month Cell Detail Modal */}
      {bankCellEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setBankCellEdit(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {bankCellEdit.bank.bankName} · {bankCellEdit.month}/{year}
              </h3>
              <button type="button" onClick={() => setBankCellEdit(null)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveBankCellDetail} className="space-y-3 text-sm">
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={bankCellEdit.clientSent}
                  onChange={(e) =>
                    setBankCellEdit({ ...bankCellEdit, clientSent: e.target.checked })
                  }
                  className="rounded border-slate-300 w-4 h-4"
                />
                Dòng 1: Khách hàng đã gửi sao kê tháng này
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={bankCellEdit.staffEntered}
                  onChange={(e) =>
                    setBankCellEdit({ ...bankCellEdit, staffEntered: e.target.checked })
                  }
                  className="rounded border-slate-300 w-4 h-4"
                />
                Dòng 2: Nhân viên đã nhập phần mềm kế toán
              </label>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nhân viên nhập / thực hiện tháng {bankCellEdit.month}
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 border border-slate-200 rounded-lg bg-slate-50">
                  {staff
                    .filter((s) => s.active !== false)
                    .map((s) => {
                      const active = bankCellEdit.performers.includes(s.shortName);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setBankCellEdit({
                              ...bankCellEdit,
                              performers: active
                                ? bankCellEdit.performers.filter((n) => n !== s.shortName)
                                : [...bankCellEdit.performers, s.shortName],
                            })
                          }
                          className={`px-2.5 py-1 rounded text-sm border ${
                            active
                              ? 'bg-blue-700 text-white border-blue-800 font-bold'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {s.shortName}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ghi chú tháng {bankCellEdit.month}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={bankCellEdit.note}
                  onChange={(e) => setBankCellEdit({ ...bankCellEdit, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBankCellEdit(null)}
                  className="px-3 py-1.5 text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 font-bold text-white bg-blue-700 rounded-lg"
                >
                  Lưu ô tháng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Loan Month Cell Detail Modal */}
      {loanCellEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setLoanCellEdit(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Khoản vay {loanCellEdit.loan.bankName} · {loanCellEdit.month}/{year}
              </h3>
              <button type="button" onClick={() => setLoanCellEdit(null)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveLoanCellDetail} className="space-y-3 text-sm">
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={loanCellEdit.docReceived}
                  onChange={(e) =>
                    setLoanCellEdit({ ...loanCellEdit, docReceived: e.target.checked })
                  }
                  className="rounded border-slate-300 w-4 h-4"
                />
                Dòng 1: Đã nhận chứng từ / khế ước / lãi vay tháng này
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={loanCellEdit.entered}
                  onChange={(e) =>
                    setLoanCellEdit({ ...loanCellEdit, entered: e.target.checked })
                  }
                  className="rounded border-slate-300 w-4 h-4"
                />
                Dòng 2: Đã hạch toán khoản vay vào phần mềm
              </label>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nhân viên hạch toán tháng {loanCellEdit.month}
                </label>
                <div className="flex flex-wrap gap-1.5 p-2 border border-slate-200 rounded-lg bg-slate-50">
                  {staff
                    .filter((s) => s.active !== false)
                    .map((s) => {
                      const active = loanCellEdit.performers.includes(s.shortName);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setLoanCellEdit({
                              ...loanCellEdit,
                              performers: active
                                ? loanCellEdit.performers.filter((n) => n !== s.shortName)
                                : [...loanCellEdit.performers, s.shortName],
                            })
                          }
                          className={`px-2.5 py-1 rounded text-sm border ${
                            active
                              ? 'bg-amber-700 text-white border-amber-800 font-bold'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {s.shortName}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú tháng</label>
                <input
                  type="text"
                  maxLength={120}
                  value={loanCellEdit.note}
                  onChange={(e) => setLoanCellEdit({ ...loanCellEdit, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLoanCellEdit(null)}
                  className="px-3 py-1.5 text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 font-bold text-white bg-amber-700 rounded-lg"
                >
                  Lưu ô tháng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bank Officers & Contacts Modal */}
      <AgencyContactsModal
        company={contactCompany}
        defaultDepartment="CAN_BO_NGAN_HANG"
        onClose={() => setContactCompany(null)}
      />

      {/* Dedicated Bulk Bank Import Modal */}
      <BulkImportBanksModal
        isOpen={bulkImportModalOpen}
        onClose={() => setBulkImportModalOpen(false)}
        targetYear={year}
      />
    </div>
  );
};
