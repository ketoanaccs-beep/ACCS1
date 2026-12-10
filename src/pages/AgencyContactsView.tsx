import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Building2,
  Copy,
  Download,
  Edit3,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { CreateAgencyContactInput, useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  AGENCY_CONTACT_DEPT_LABELS,
  AgencyContact,
  AgencyContactDepartment,
  Company,
  EntityType,
} from '../types/models';
import { PageSizeOption, PaginationBar, paginateSlice } from '../components/PaginationBar';
import { compressImageToDataUrl } from '../utils/imageCompress';

interface AgencyContactsViewProps {
  entityScope?: EntityType;
  onInspectCompany: (company: Company) => void;
}

const DEPT_COLORS: Record<AgencyContactDepartment, { bg: string; text: string; border: string }> = {
  CAN_BO_THUE: { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' },
  CAN_BO_BHXH: { bg: '#f0fdf4', text: '#15803d', border: '#bbf7d0' },
  HO_TRO_HDDT: { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' },
  CAN_BO_NGAN_HANG: { bg: '#fffbeb', text: '#b45309', border: '#fde68a' },
  HO_TRO_PM: { bg: '#f5f3ff', text: '#6d28d9', border: '#ddd6fe' },
  KHAC: { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' },
};

export const AgencyContactsView: React.FC<AgencyContactsViewProps> = ({
  entityScope,
  onInspectCompany,
}) => {
  const {
    companies,
    agencyContacts,
    createAgencyContact,
    updateAgencyContact,
    deleteAgencyContact,
    showToast,
  } = useWorkspace();
  const { canAdd, canEdit, canDelete } = useAuth();

  const [scopeFilter, setScopeFilter] = useState<'ALL' | EntityType>(entityScope || 'ALL');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<'ALL' | AgencyContactDepartment>('ALL');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AgencyContact | null>(null);
  const [form, setForm] = useState<CreateAgencyContactInput>({
    companyId: '',
    department: 'CAN_BO_THUE',
    roleLabel: '',
    fullName: '',
    phone: '',
    zaloName: '',
    zaloImageDataUrl: '',
    note: '',
  });

  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);
  const scopedCompanies = useMemo(
    () =>
      scopeFilter === 'ALL'
        ? companies
        : companies.filter((c) => c.entityType === scopeFilter),
    [companies, scopeFilter]
  );

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agencyContacts.filter((ct) => {
      const comp = companyMap.get(ct.companyId);
      if (scopeFilter !== 'ALL' && comp && comp.entityType !== scopeFilter) return false;
      if (deptFilter !== 'ALL' && ct.department !== deptFilter) return false;
      if (companyFilter !== 'ALL' && ct.companyId !== companyFilter) return false;
      if (!q) return true;
      return (
        ct.fullName.toLowerCase().includes(q) ||
        ct.phone.toLowerCase().includes(q) ||
        ct.zaloName.toLowerCase().includes(q) ||
        ct.roleLabel.toLowerCase().includes(q) ||
        ct.note.toLowerCase().includes(q) ||
        (comp?.name.toLowerCase().includes(q) ?? false) ||
        (comp?.internalCode.toLowerCase().includes(q) ?? false) ||
        (comp?.taxCode.toLowerCase().includes(q) ?? false)
      );
    });
  }, [agencyContacts, companyMap, scopeFilter, deptFilter, companyFilter, search]);

  const paginatedContacts = useMemo(
    () => paginateSlice(filteredContacts, currentPage, pageSize),
    [filteredContacts, currentPage, pageSize]
  );

  const deptCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: 0 };
    (Object.keys(AGENCY_CONTACT_DEPT_LABELS) as AgencyContactDepartment[]).forEach((d) => {
      counts[d] = 0;
    });
    agencyContacts.forEach((ct) => {
      const comp = companyMap.get(ct.companyId);
      if (scopeFilter !== 'ALL' && comp && comp.entityType !== scopeFilter) return;
      counts.ALL++;
      counts[ct.department] = (counts[ct.department] || 0) + 1;
    });
    return counts;
  }, [agencyContacts, companyMap, scopeFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      companyId: scopedCompanies[0]?.id || '',
      department: deptFilter === 'ALL' ? 'CAN_BO_THUE' : deptFilter,
      roleLabel: '',
      fullName: '',
      phone: '',
      zaloName: '',
      zaloImageDataUrl: '',
      note: '',
    });
    setModalOpen(true);
  };

  const openEdit = (ct: AgencyContact) => {
    setEditing(ct);
    setForm({
      companyId: ct.companyId,
      department: ct.department,
      roleLabel: ct.roleLabel,
      fullName: ct.fullName,
      phone: ct.phone,
      zaloName: ct.zaloName,
      zaloImageDataUrl: ct.zaloImageDataUrl,
      note: ct.note,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId || !form.fullName.trim()) {
      showToast('Vui lòng chọn đơn vị và nhập họ tên cán bộ.');
      return;
    }
    const compName = companyMap.get(form.companyId)?.name || '';
    if (editing) {
      await updateAgencyContact(editing.id, form, compName);
    } else {
      await createAgencyContact(form, compName);
    }
    setModalOpen(false);
  };

  const handleZaloUpload = async (file: File) => {
    try {
      const res = await compressImageToDataUrl(file);
      setForm((prev) => ({ ...prev, zaloImageDataUrl: res.dataUrl }));
    } catch {
      showToast('Không thể xử lý ảnh này.');
    }
  };

  const exportExcel = () => {
    const rows = filteredContacts.map((ct, idx) => {
      const comp = companyMap.get(ct.companyId);
      return {
        STT: idx + 1,
        Ma_Cong_Ty: comp?.internalCode || '',
        Ten_Cong_Ty: comp?.name || '',
        Ma_So_Thue: comp?.taxCode || '',
        Nhom_Can_Bo: AGENCY_CONTACT_DEPT_LABELS[ct.department],
        Ho_Ten: ct.fullName,
        Chuc_Vu_Vai_Tro: ct.roleLabel,
        So_Dien_Thoai: ct.phone,
        Ten_Zalo: ct.zaloName,
        Ghi_Chu: ct.note,
      };
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Danh_Ba_Can_Bo_QL');
    XLSX.writeFile(wb, 'Danh_Ba_Tap_Trung_Can_Bo_Quan_Ly.xlsx');
    showToast(`Đã xuất ${rows.length} đầu mối cán bộ quản lý ra Excel.`);
  };

  return (
    <div className="space-y-4">
      {/* Summary Category Cards */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-blue-700" />
              Danh bạ tập trung toàn bộ Cán bộ quản lý & Đầu mối liên hệ ({deptCounts.ALL})
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Tra cứu tập trung cán bộ Thuế, BHXH, Ngân hàng, hỗ trợ HĐĐT và phần mềm của tất cả đơn vị tại một nơi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg"
            >
              <Download className="w-4 h-4" />
              Xuất Excel
            </button>
            {canAdd && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Thêm cán bộ / đầu mối
              </button>
            )}
          </div>
        </div>

        {/* Department Tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              setDeptFilter('ALL');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 text-sm font-bold rounded-lg border ${
              deptFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Tất cả ({deptCounts.ALL})
          </button>
          {(Object.keys(AGENCY_CONTACT_DEPT_LABELS) as AgencyContactDepartment[]).map((dept) => {
            const col = DEPT_COLORS[dept];
            const active = deptFilter === dept;
            return (
              <button
                key={dept}
                type="button"
                onClick={() => {
                  setDeptFilter(dept);
                  setCurrentPage(1);
                }}
                style={
                  active
                    ? { backgroundColor: col.text, color: '#fff', borderColor: col.text }
                    : { backgroundColor: col.bg, color: col.text, borderColor: col.border }
                }
                className="px-3 py-1.5 text-sm font-bold rounded-lg border transition-colors"
              >
                {AGENCY_CONTACT_DEPT_LABELS[dept]} ({deptCounts[dept] || 0})
              </button>
            );
          })}
        </div>

        {/* Search & Company Filter */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm tên cán bộ, SĐT, Zalo, tên công ty, MST..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <select
            value={scopeFilter}
            onChange={(e) => {
              setScopeFilter(e.target.value as 'ALL' | EntityType);
              setCompanyFilter('ALL');
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-semibold"
          >
            <option value="ALL">Phân hệ: Tất cả đơn vị</option>
            <option value="DOANH_NGHIEP">Doanh nghiệp</option>
            <option value="HO_KINH_DOANH">Hộ kinh doanh</option>
          </select>

          <select
            value={companyFilter}
            onChange={(e) => {
              setCompanyFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white max-w-xs"
          >
            <option value="ALL">Đơn vị: Tất cả ({scopedCompanies.length})</option>
            {scopedCompanies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.internalCode} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {paginatedContacts.length === 0 ? (
          <div className="p-12 text-center text-base text-slate-500">
            Không tìm thấy cán bộ quản lý / người liên hệ nào phù hợp.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-bold text-center w-12">STT</th>
                  <th className="px-4 py-3 font-bold min-w-[220px]">Đơn vị quản lý</th>
                  <th className="px-4 py-3 font-bold min-w-[170px]">Bộ phận / Cơ quan</th>
                  <th className="px-4 py-3 font-bold min-w-[180px]">Họ tên & Vai trò</th>
                  <th className="px-4 py-3 font-bold min-w-[150px]">Số điện thoại</th>
                  <th className="px-4 py-3 font-bold min-w-[160px]">Zalo / QR</th>
                  <th className="px-4 py-3 font-bold min-w-[200px]">Ghi chú</th>
                  <th className="px-4 py-3 font-bold text-right w-24">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedContacts.map((ct, idx) => {
                  const comp = companyMap.get(ct.companyId);
                  const col = DEPT_COLORS[ct.department] || DEPT_COLORS.KHAC;
                  return (
                    <tr
                      key={ct.id}
                      className={idx % 2 === 0 ? 'bg-white hover:bg-blue-50/30' : 'bg-slate-50/70 hover:bg-blue-50/40'}
                    >
                      <td className="px-4 py-3 text-center font-bold tabular-nums text-slate-500">
                        {(currentPage - 1) * (pageSize === 'ALL' ? 0 : pageSize) + idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        {comp ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => onInspectCompany(comp)}
                              className="font-bold text-slate-900 hover:text-blue-700 text-left inline-flex items-center gap-1"
                            >
                              <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                              <span>
                                {comp.internalCode} · {comp.name}
                              </span>
                            </button>
                            <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                              MST: {comp.taxCode || '—'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Dùng chung</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          style={{
                            backgroundColor: col.bg,
                            color: col.text,
                            borderColor: col.border,
                          }}
                          className="inline-block px-2.5 py-1 rounded-md border text-xs font-bold"
                        >
                          {AGENCY_CONTACT_DEPT_LABELS[ct.department]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 text-base">{ct.fullName}</div>
                        {ct.roleLabel && (
                          <div className="text-xs text-slate-600 mt-0.5">{ct.roleLabel}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {ct.phone ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="font-bold text-slate-900 tabular-nums">{ct.phone}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(ct.phone).catch(() => {});
                                showToast(`Đã chép SĐT ${ct.phone}`);
                              }}
                              className="p-1 text-slate-400 hover:text-blue-700"
                              title="Chép SĐT"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {ct.zaloName && (
                            <span className="inline-flex items-center gap-1 text-blue-800 font-semibold">
                              <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                              {ct.zaloName}
                            </span>
                          )}
                          {ct.zaloImageDataUrl && (
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(ct.zaloImageDataUrl)}
                              className="px-2 py-0.5 text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 rounded"
                            >
                              Xem ảnh Zalo
                            </button>
                          )}
                          {!ct.zaloName && !ct.zaloImageDataUrl && '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{ct.note || '—'}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(ct)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 rounded"
                            title="Sửa thông tin"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => deleteAgencyContact(ct.id, comp?.name || '')}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                            title="Xóa cán bộ"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          totalItems={filteredContacts.length}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="cán bộ"
        />
      </div>

      {/* Add / Edit Contact Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editing ? 'Sửa thông tin cán bộ quản lý' : 'Thêm cán bộ quản lý / đầu mối mới'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Đơn vị *</label>
                  <select
                    required
                    value={form.companyId}
                    onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Chọn đơn vị --</option>
                    {scopedCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.internalCode} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bộ phận / Nhóm *</label>
                  <select
                    value={form.department}
                    onChange={(e) =>
                      setForm({ ...form, department: e.target.value as AgencyContactDepartment })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {(Object.keys(AGENCY_CONTACT_DEPT_LABELS) as AgencyContactDepartment[]).map(
                      (dept) => (
                        <option key={dept} value={dept}>
                          {AGENCY_CONTACT_DEPT_LABELS[dept]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Họ tên cán bộ *</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Chức vụ / Vai trò</label>
                  <input
                    type="text"
                    placeholder="VD: Cán bộ đội kê khai, GDV Vietcombank..."
                    value={form.roleLabel}
                    onChange={(e) => setForm({ ...form, roleLabel: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Số điện thoại</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tên Zalo</label>
                  <input
                    type="text"
                    value={form.zaloName}
                    onChange={(e) => setForm({ ...form, zaloName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ảnh Zalo / QR</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg cursor-pointer">
                    <Upload className="w-4 h-4" />
                    Chọn ảnh Zalo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) handleZaloUpload(e.target.files[0]);
                      }}
                    />
                  </label>
                  {form.zaloImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, zaloImageDataUrl: '' })}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Gỡ ảnh
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú</label>
                <textarea
                  rows={2}
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Lưu cán bộ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Zalo Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-6"
          onClick={() => setLightboxUrl(null)}
        >
          <img src={lightboxUrl} alt="Ảnh Zalo cán bộ" className="max-h-[85vh] rounded-xl" />
        </div>
      )}
    </div>
  );
};
