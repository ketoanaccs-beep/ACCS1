import React, { useMemo, useState } from 'react';
import {
  Archive,
  CalendarClock,
  Download,
  Edit3,
  FileOutput,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { CreateCompanyInput, useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  COMPANY_STATUS_LABELS,
  Company,
  EntityType,
  LOAN_STATUS_LABELS,
} from '../types/models';
import { exportCompanyListWorkbook } from '../utils/exportCompany';
import { BulkImportCompaniesModal } from '../components/BulkImportCompaniesModal';
import { AgencyContactsModal } from '../components/AgencyContactsModal';
import { PageSizeOption, PaginationBar, paginateSlice } from '../components/PaginationBar';
import { StaffAssignmentFields } from '../components/StaffMultiSelect';
import { formatVnDate } from '../data/vietnamBanks';

interface CompaniesViewProps {
  entityScope: EntityType;
  onInspectCompany: (company: Company) => void;
}

const emptyForm = (nextOrder: number, scope: EntityType): CreateCompanyInput => ({
  orderIndex: nextOrder,
  internalCode: `${scope === 'HO_KINH_DOANH' ? 'HKD' : 'DN'}${String(nextOrder).padStart(3, '0')}`,
  name: '',
  taxCode: '',
  entityType: scope,
  businessType: '',
  filingFrequency: 'QUY',
  assignedStaffId: '',
  assignedStaffName: '',
  performerNames: [],
  status: 'DANG_HOAT_DONG',
  pauseFrom: '',
  pauseTo: '',
  contractEndedAt: '',
  contractEndReason: '',
  contractRenewedAt: '',
  hasLoan: false,
  loanDocStatus: 'KHONG_VAY',
  loanNote: '',
  debtReconciliationSent: false,
  debtNote: '',
  bankReviewNote: '',
  notes: '',
});

export const CompaniesView: React.FC<CompaniesViewProps> = ({
  entityScope,
  onInspectCompany,
}) => {
  const {
    companies,
    staff,
    agencyContacts,
    createCompany,
    updateCompany,
    deleteCompany,
    recordLog,
    showToast,
  } = useWorkspace();
  const { canAdd, canEdit, canDelete } = useAuth();

  const [viewTab, setViewTab] = useState<'ACTIVE' | 'EXPIRED'>('ACTIVE');
  const [search, setSearch] = useState('');
  const [freqFilter, setFreqFilter] = useState<'ALL' | 'THANG' | 'QUY'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DANG_HOAT_DONG' | 'TAM_DUNG'>('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);

  const [modalOpen, setModalOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState<CreateCompanyInput>(emptyForm(1, entityScope));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Company | null>(null);
  const [contactCompany, setContactCompany] = useState<Company | null>(null);

  const contactCountByCompany = useMemo(() => {
    const map = new Map<string, number>();
    agencyContacts.forEach((c) => {
      map.set(c.companyId, (map.get(c.companyId) || 0) + 1);
    });
    return map;
  }, [agencyContacts]);

  const scopeLabel = entityScope === 'HO_KINH_DOANH' ? 'Hộ kinh doanh' : 'Doanh nghiệp';

  const scopedCompanies = useMemo(
    () => companies.filter((c) => c.entityType === entityScope),
    [companies, entityScope]
  );

  const activeTabCompanies = useMemo(
    () => scopedCompanies.filter((c) => c.status !== 'HET_HOP_DONG' && c.status !== 'NGUNG_HOAT_DONG'),
    [scopedCompanies]
  );

  const expiredTabCompanies = useMemo(
    () => scopedCompanies.filter((c) => c.status === 'HET_HOP_DONG' || c.status === 'NGUNG_HOAT_DONG'),
    [scopedCompanies]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = viewTab === 'ACTIVE' ? activeTabCompanies : expiredTabCompanies;
    return source.filter((c) => {
      if (freqFilter !== 'ALL' && c.filingFrequency !== freqFilter) return false;
      if (viewTab === 'ACTIVE' && statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (
        staffFilter !== 'ALL' &&
        c.assignedStaffId !== staffFilter &&
        !(c.performerNames || []).includes(staff.find((s) => s.id === staffFilter)?.shortName || '__')
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.internalCode.toLowerCase().includes(q) ||
        c.taxCode.toLowerCase().includes(q) ||
        c.assignedStaffName.toLowerCase().includes(q) ||
        (c.performerNames || []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [viewTab, activeTabCompanies, expiredTabCompanies, search, freqFilter, statusFilter, staffFilter, staff]);

  const pagedRows = useMemo(
    () => paginateSlice(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  const openCreate = () => {
    const nextOrder =
      scopedCompanies.length > 0
        ? Math.max(...scopedCompanies.map((c) => c.orderIndex)) + 1
        : 1;
    setEditing(null);
    setForm(emptyForm(nextOrder, entityScope));
    setModalOpen(true);
  };

  const openEdit = (company: Company) => {
    setEditing(company);
    setForm({
      orderIndex: company.orderIndex,
      internalCode: company.internalCode,
      name: company.name,
      taxCode: company.taxCode,
      entityType: company.entityType,
      businessType: company.businessType,
      filingFrequency: company.filingFrequency,
      assignedStaffId: company.assignedStaffId,
      assignedStaffName: company.assignedStaffName,
      performerNames: company.performerNames || [],
      status: company.status,
      pauseFrom: company.pauseFrom || '',
      pauseTo: company.pauseTo || '',
      contractEndedAt: company.contractEndedAt || '',
      contractEndReason: company.contractEndReason || '',
      contractRenewedAt: company.contractRenewedAt || '',
      hasLoan: company.hasLoan,
      loanDocStatus: company.loanDocStatus,
      loanNote: company.loanNote,
      debtReconciliationSent: company.debtReconciliationSent,
      debtNote: company.debtNote,
      bankReviewNote: company.bankReviewNote,
      notes: company.notes,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.internalCode.trim()) return;
    setSaving(true);
    try {
      const staffObj = staff.find((s) => s.shortName === form.assignedStaffName);
      const payload: Partial<CreateCompanyInput> = {
        orderIndex: form.orderIndex,
        internalCode: form.internalCode,
        name: form.name,
        taxCode: form.taxCode,
        entityType: form.entityType,
        businessType: form.businessType,
        filingFrequency: form.filingFrequency,
        assignedStaffId: staffObj?.id || form.assignedStaffId,
        assignedStaffName: form.assignedStaffName,
        performerNames: form.performerNames || [],
        status: form.status,
        pauseFrom: form.status === 'TAM_DUNG' ? form.pauseFrom || '' : '',
        pauseTo: form.status === 'TAM_DUNG' ? form.pauseTo || '' : '',
        contractEndedAt:
          form.status === 'HET_HOP_DONG' || form.status === 'NGUNG_HOAT_DONG'
            ? form.contractEndedAt || new Date().toISOString().slice(0, 10)
            : form.contractEndedAt || '',
        contractEndReason:
          form.status === 'HET_HOP_DONG' || form.status === 'NGUNG_HOAT_DONG'
            ? form.contractEndReason || ''
            : '',
        notes: form.notes,
      };
      if (editing) {
        await updateCompany(editing.id, payload);
      } else {
        await createCompany({ ...form, ...payload } as CreateCompanyInput);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRenewContract = async (company: Company) => {
    const today = new Date().toISOString().slice(0, 10);
    await updateCompany(company.id, {
      status: 'DANG_HOAT_DONG',
      contractRenewedAt: today,
      pauseFrom: '',
      pauseTo: '',
      notes: company.notes
        ? `${company.notes} | Ký lại HĐ ngày ${formatVnDate(today)}`
        : `Ký lại hợp đồng ngày ${formatVnDate(today)}`,
    });
    await recordLog(
      'CONG_TY',
      'TRANG_THAI',
      `Ký lại hợp đồng & chuyển ${company.internalCode} (${company.name}) vào bảng theo dõi chính`,
      company.id,
      company.name
    );
    showToast(`Đã ký lại hợp đồng và chuyển ${company.name} vào bảng theo dõi!`);
  };

  const handleMoveToExpired = async (company: Company) => {
    const today = new Date().toISOString().slice(0, 10);
    await updateCompany(company.id, {
      status: 'HET_HOP_DONG',
      contractEndedAt: today,
    });
    await recordLog(
      'CONG_TY',
      'TRANG_THAI',
      `Chuyển ${company.internalCode} (${company.name}) vào Kho hết hợp đồng`,
      company.id,
      company.name
    );
    showToast(`Đã chuyển ${company.name} sang Kho hết hợp đồng`);
  };

  const handleExportList = async () => {
    exportCompanyListWorkbook(filtered);
    await recordLog('CONG_TY', 'TRICH_XUAT', `Xuất danh sách ${filtered.length} ${scopeLabel} ra Excel`);
    showToast(`Đã xuất danh sách ${scopeLabel} ra file Excel`);
  };

  return (
    <div className="space-y-4">
      {/* Top View Tabs: Main Tracking vs Expired Contract Archive */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setViewTab('ACTIVE');
              setCurrentPage(1);
            }}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              viewTab === 'ACTIVE'
                ? 'bg-white text-blue-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bảng theo dõi chính ({activeTabCompanies.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setViewTab('EXPIRED');
              setCurrentPage(1);
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-semibold transition-colors whitespace-nowrap ${
              viewTab === 'EXPIRED'
                ? 'bg-white text-rose-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Archive className="w-4 h-4" />
            Kho {scopeLabel} hết hợp đồng ({expiredTabCompanies.length})
          </button>
        </div>

        <div className="text-sm text-slate-600">
          {viewTab === 'ACTIVE'
            ? 'Hiển thị các đơn vị Đang hoạt động & Tạm dừng (có lịch tạm dừng từ ngày - đến ngày)'
            : 'Quản lý riêng các đơn vị đã hết / ngừng hợp đồng — bấm "Ký lại hợp đồng" để đưa lại vào bảng theo dõi'}
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[230px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={`Tìm mã, tên ${scopeLabel.toLowerCase()}, MST, nhân viên...`}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <select
            value={freqFilter}
            onChange={(e) => {
              setFreqFilter(e.target.value as typeof freqFilter);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="ALL">Kỳ kê khai: Tất cả</option>
            <option value="THANG">Kê khai theo Tháng</option>
            <option value="QUY">Kê khai theo Quý</option>
          </select>
          {viewTab === 'ACTIVE' && (
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as typeof statusFilter);
                setCurrentPage(1);
              }}
              className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
            >
              <option value="ALL">Trạng thái: Tất cả</option>
              <option value="DANG_HOAT_DONG">Đang hoạt động</option>
              <option value="TAM_DUNG">Đang tạm dừng</option>
            </select>
          )}
          <select
            value={staffFilter}
            onChange={(e) => {
              setStaffFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-700"
          >
            <option value="ALL">Phụ trách / Thực hiện: Tất cả</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortName} ({s.displayName})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportList}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Xuất Excel
          </button>
          {canAdd && (
            <>
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Cổng nhập Excel (Cập nhật / Mới)
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Thêm {scopeLabel}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Master Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-sm text-slate-600">
          <span>
            Phân hệ <strong className="text-slate-900">{scopeLabel}</strong> ({filtered.length} đơn vị) — Dùng chung cho 5 nghiệp vụ kế toán
          </span>
          <span>Nhấn tên đơn vị để xem & trích xuất hồ sơ 360°</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-base font-medium text-slate-700">
              {viewTab === 'EXPIRED'
                ? `Chưa có ${scopeLabel.toLowerCase()} nào trong Kho hết hợp đồng`
                : `Chưa có ${scopeLabel.toLowerCase()} nào phù hợp`}
            </p>
            {viewTab === 'ACTIVE' && canAdd && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setBulkOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Nhập hàng loạt Excel
                </button>
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  <Plus className="w-4 h-4" />
                  Thêm {scopeLabel} đầu tiên
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 font-bold text-center w-12">STT</th>
                    <th className="px-3 py-3 font-bold w-24">Mã đơn vị</th>
                    <th className="px-3 py-3 font-bold min-w-[230px]">Tên {scopeLabel}</th>
                    <th className="px-3 py-3 font-bold w-32">Mã số thuế</th>
                    <th className="px-3 py-3 font-bold w-28">Kỳ kê khai</th>
                    <th className="px-3 py-3 font-bold min-w-[160px]">Phụ trách / Thực hiện</th>
                    <th className="px-3 py-3 font-bold w-32">Hồ sơ vay</th>
                    <th className="px-3 py-3 font-bold min-w-[180px]">Trạng thái & Thời hạn</th>
                    <th className="px-3 py-3 font-bold text-right w-44">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedRows.map((c, idx) => {
                    const rowBg =
                      c.status === 'TAM_DUNG'
                        ? 'bg-amber-50/70'
                        : c.status === 'HET_HOP_DONG' || c.status === 'NGUNG_HOAT_DONG'
                        ? 'bg-rose-50/50'
                        : idx % 2 === 1
                        ? 'bg-slate-50/70'
                        : 'bg-white';

                    return (
                      <tr key={c.id} className={`${rowBg} hover:bg-blue-50/40 transition-colors`}>
                        <td className="px-3 py-3 text-center tabular-nums text-slate-600 font-semibold">
                          {c.orderIndex}
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900 whitespace-nowrap">
                          {c.internalCode}
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => onInspectCompany(c)}
                            className="text-left font-bold text-blue-900 hover:text-blue-700 transition-colors text-[15px]"
                          >
                            {c.name}
                          </button>
                          {c.businessType && (
                            <div className="text-xs text-slate-600 mt-0.5">{c.businessType}</div>
                          )}
                        </td>
                        <td className="px-3 py-3 tabular-nums text-slate-800 font-medium">
                          {c.taxCode || '—'}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded font-semibold ${
                              c.filingFrequency === 'THANG'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-sky-50 text-sky-900'
                            }`}
                          >
                            {c.filingFrequency === 'THANG' ? 'Theo Tháng' : 'Theo Quý'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-slate-800">
                          <div className="font-semibold">
                            PT: {c.assignedStaffName || '—'}
                          </div>
                          {c.performerNames && c.performerNames.length > 0 && (
                            <div className="text-xs text-slate-600 mt-0.5">
                              TH: {c.performerNames.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className={
                              c.loanDocStatus === 'THIEU_HO_SO'
                                ? 'text-red-700 font-bold'
                                : c.loanDocStatus === 'DU_HO_SO'
                                ? 'text-emerald-700 font-semibold'
                                : 'text-slate-400'
                            }
                          >
                            {c.hasLoan ? LOAN_STATUS_LABELS[c.loanDocStatus] : 'Không vay'}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div
                            className={`font-bold ${
                              c.status === 'DANG_HOAT_DONG'
                                ? 'text-emerald-700'
                                : c.status === 'TAM_DUNG'
                                ? 'text-amber-800'
                                : 'text-rose-700'
                            }`}
                          >
                            {COMPANY_STATUS_LABELS[c.status]}
                          </div>
                          {c.status === 'TAM_DUNG' && (c.pauseFrom || c.pauseTo) && (
                            <div className="text-xs text-amber-900 mt-0.5 inline-flex items-center gap-1">
                              <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {formatVnDate(c.pauseFrom)} → {formatVnDate(c.pauseTo)}
                              </span>
                            </div>
                          )}
                          {(c.status === 'HET_HOP_DONG' || c.status === 'NGUNG_HOAT_DONG') && (
                            <div className="text-xs text-rose-800 mt-0.5 space-y-0.5">
                              {c.contractEndedAt && <div>Hết HĐ: {formatVnDate(c.contractEndedAt)}</div>}
                              {c.contractEndReason && <div className="italic">{c.contractEndReason}</div>}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {viewTab === 'EXPIRED' && canEdit && (
                              <button
                                type="button"
                                onClick={() => handleRenewContract(c)}
                                title="Ký lại hợp đồng mới và đưa lại vào bảng theo dõi chính"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Ký lại HĐ
                              </button>
                            )}
                            {viewTab === 'ACTIVE' && canEdit && (
                              <button
                                type="button"
                                onClick={() => handleMoveToExpired(c)}
                                title="Chuyển vào kho hết hợp đồng"
                                className="p-1.5 text-rose-700 hover:bg-rose-100 rounded-md transition-colors"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setContactCompany(c)}
                              title="Cán bộ quản lý & Người hướng dẫn"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>CBQL</span>
                              {(contactCountByCompany.get(c.id) || 0) > 0 && (
                                <span className="font-bold">({contactCountByCompany.get(c.id)})</span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onInspectCompany(c)}
                              title="Xem hồ sơ 360° & Trích xuất Excel"
                              className="p-1.5 text-blue-700 hover:bg-blue-100 rounded-md transition-colors"
                            >
                              <FileOutput className="w-4 h-4" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEdit(c)}
                                title="Chỉnh sửa"
                                className="p-1.5 text-slate-700 hover:text-slate-900 hover:bg-slate-200 rounded-md transition-colors"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(c)}
                                title="Xóa"
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-100 rounded-md transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={filtered.length}
              currentPage={currentPage}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel={scopeLabel.toLowerCase()}
            />
          </>
        )}
      </div>

      {/* Bulk Import Modal */}
      <BulkImportCompaniesModal
        open={bulkOpen}
        entityScope={entityScope}
        onClose={() => setBulkOpen(false)}
      />

      {/* Add / Edit Company Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editing ? `Chỉnh sửa ${editing.internalCode}` : `Thêm ${scopeLabel} mới`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">STT *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.orderIndex}
                    onChange={(e) => setForm({ ...form, orderIndex: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Mã số đơn vị *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    placeholder={entityScope === 'HO_KINH_DOANH' ? 'VD: HKD001' : 'VD: DN001'}
                    value={form.internalCode}
                    onChange={(e) => setForm({ ...form, internalCode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Mã số thuế
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    placeholder="0700xxxxxx"
                    value={form.taxCode}
                    onChange={(e) => setForm({ ...form, taxCode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Tên {scopeLabel} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Phân hệ</label>
                  <select
                    value={form.entityType}
                    onChange={(e) =>
                      setForm({ ...form, entityType: e.target.value as Company['entityType'] })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="HO_KINH_DOANH">Hộ kinh doanh</option>
                    <option value="DOANH_NGHIEP">Doanh nghiệp</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Kỳ kê khai mặc định
                  </label>
                  <select
                    value={form.filingFrequency}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        filingFrequency: e.target.value as Company['filingFrequency'],
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="QUY">Theo Quý</option>
                    <option value="THANG">Theo Tháng</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as Company['status'] })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="DANG_HOAT_DONG">Đang hoạt động</option>
                    <option value="TAM_DUNG">Tạm dừng</option>
                    <option value="HET_HOP_DONG">Hết hợp đồng (Kho lưu trữ)</option>
                    <option value="NGUNG_HOAT_DONG">Ngừng hoạt động</option>
                  </select>
                </div>
              </div>

              {form.status === 'TAM_DUNG' && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-amber-900 mb-1">
                      Tạm dừng từ ngày
                    </label>
                    <input
                      type="date"
                      value={form.pauseFrom || ''}
                      onChange={(e) => setForm({ ...form, pauseFrom: e.target.value })}
                      className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-amber-900 mb-1">
                      Tạm dừng đến ngày
                    </label>
                    <input
                      type="date"
                      value={form.pauseTo || ''}
                      onChange={(e) => setForm({ ...form, pauseTo: e.target.value })}
                      className="w-full px-3 py-2 border border-amber-300 rounded-lg bg-white text-sm"
                    />
                  </div>
                </div>
              )}

              {(form.status === 'HET_HOP_DONG' || form.status === 'NGUNG_HOAT_DONG') && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-rose-900 mb-1">
                      Ngày hết / ngừng hợp đồng
                    </label>
                    <input
                      type="date"
                      value={form.contractEndedAt || ''}
                      onChange={(e) => setForm({ ...form, contractEndedAt: e.target.value })}
                      className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-rose-900 mb-1">
                      Lý do hết hợp đồng
                    </label>
                    <input
                      type="text"
                      placeholder="VD: Khách tự làm, tạm ngưng dịch vụ..."
                      value={form.contractEndReason || ''}
                      onChange={(e) => setForm({ ...form, contractEndReason: e.target.value })}
                      className="w-full px-3 py-2 border border-rose-300 rounded-lg bg-white text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Hình thức kinh doanh / Ngành nghề
                </label>
                <input
                  type="text"
                  maxLength={160}
                  placeholder="VD: Tạp hóa, Xây dựng, Vận tải, Dịch vụ..."
                  value={form.businessType}
                  onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <StaffAssignmentFields
                staff={staff}
                responsibleName={form.assignedStaffName}
                performerNames={form.performerNames || []}
                onChangeResponsible={(val) => {
                  const found = staff.find((s) => s.shortName === val);
                  setForm({
                    ...form,
                    assignedStaffName: val,
                    assignedStaffId: found?.id || '',
                  });
                }}
                onChangePerformers={(names) => setForm({ ...form, performerNames: names })}
              />

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Ghi chú chung
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                >
                  {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : `Thêm ${scopeLabel}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setConfirmDelete(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Xác nhận xóa đơn vị</h3>
            <p className="text-sm text-slate-700">
              Bạn có chắc chắn muốn xóa <strong>{confirmDelete.internalCode} — {confirmDelete.name}</strong> khỏi danh sách? Thao tác này sẽ được ghi vào nhật ký hệ thống.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteCompany(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Xóa đơn vị
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Agency Contacts Modal */}
      <AgencyContactsModal
        company={contactCompany}
        onClose={() => setContactCompany(null)}
      />
    </div>
  );
};
