import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Link2,
  Plus,
  Search,
  Settings2,
  Trash2,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import { CreatePortalInput, useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  AgencyContactDepartment,
  Company,
  EntityType,
  PORTAL_CATEGORY_LABELS,
  PortalCategory,
  PortalCredential,
  PortalPreset,
} from '../types/models';
import { AgencyContactsModal } from '../components/AgencyContactsModal';
import { PageSizeOption, PaginationBar, paginateSlice } from '../components/PaginationBar';
import { StaffAssignmentFields } from '../components/StaffMultiSelect';
import { resolvePortalStyle } from '../data/vietnamBanks';
import {
  buildConsoleAutofillScript,
  buildExtensionLaunchUrl,
  CHROME_EXTENSION_CONTENT_JS,
  CHROME_EXTENSION_MANIFEST,
  detectProvider,
  downloadTextFile,
  exportChromePasswordsCsv,
  normalizePortalUrl,
  PROVIDER_PRESETS,
} from '../utils/portalAutofill';

interface PortalsViewProps {
  entityScope: EntityType;
  onInspectCompany: (company: Company) => void;
}

const PORTAL_COLORS = [
  { colorHex: '#b91c1c', bgTint: '#fef2f2' },
  { colorHex: '#1d4ed8', bgTint: '#eff6ff' },
  { colorHex: '#0284c7', bgTint: '#f0f9ff' },
  { colorHex: '#047857', bgTint: '#ecfdf5' },
  { colorHex: '#6d28d9', bgTint: '#f5f3ff' },
  { colorHex: '#b45309', bgTint: '#fffbeb' },
  { colorHex: '#0e7490', bgTint: '#ecfeff' },
  { colorHex: '#be185d', bgTint: '#fdf2f8' },
  { colorHex: '#c2410c', bgTint: '#fff7ed' },
  { colorHex: '#4338ca', bgTint: '#eef2ff' },
];

const emptyPortal = (companyId = ''): CreatePortalInput => ({
  companyId,
  category: 'THUE_DVC',
  portalName: 'Dịch vụ công Thuế Nhà Nước',
  url: 'https://dichvucong.gdt.gov.vn/tthc/homelogin',
  username: '',
  password: '',
  pinCode: '',
  softwareVersion: '',
  dataFileName: '',
  contactInfo: '',
  responsibleStaffName: '',
  performerNames: [],
  colorHex: '',
  note: '',
});

const CATEGORY_PRESETS: Record<PortalCategory, { name: string; url: string }> = {
  THUE_DVC: { name: 'Dịch vụ công Thuế', url: 'https://dichvucong.gdt.gov.vn/tthc/homelogin' },
  HDDT_TCT: { name: 'Hóa đơn điện tử TCT', url: 'https://hoadondientu.gdt.gov.vn' },
  PHAN_MEM_KT: { name: 'MISA ASP / SME', url: 'https://asp.misa.vn' },
  HD_BAN_RA: { name: 'MISA Meinvoice', url: 'https://app.meinvoice.vn' },
  BHXH: { name: 'Dịch vụ công BHXH', url: 'https://dichvucong.baohiemxahoi.gov.vn' },
  KHAC: { name: 'Trang làm việc khác', url: '' },
};

interface DraftPresetRow {
  label: string;
  category: PortalCategory;
  portalName: string;
  urlTemplate: string;
  colorHex: string;
  bgTint: string;
  note: string;
}

const createBlankPresetRow = (idx = 0): DraftPresetRow => {
  const sw = PORTAL_COLORS[idx % PORTAL_COLORS.length];
  return {
    label: '',
    category: 'HD_BAN_RA',
    portalName: '',
    urlTemplate: 'https://',
    colorHex: sw.colorHex,
    bgTint: sw.bgTint,
    note: '',
  };
};

export const PortalsView: React.FC<PortalsViewProps> = ({
  entityScope,
  onInspectCompany,
}) => {
  const {
    companies,
    staff,
    agencyContacts,
    portalPresets,
    savePortalPresets,
    deletePortalPreset,
    portalCredentials,
    createPortalCredential,
    updatePortalCredential,
    deletePortalCredential,
    recordLog,
    showToast,
  } = useWorkspace();
  const { canAdd, canEdit, canDelete } = useAuth();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | PortalCategory>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);

  // Selected link drawer
  const [activePortalId, setActivePortalId] = useState<string | null>(null);
  const [showPassInDrawer, setShowPassInDrawer] = useState(false);

  // Add / Edit portal credential modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PortalCredential | null>(null);
  const [form, setForm] = useState<CreatePortalInput>(emptyPortal());

  // Shared Provider Catalog (multi-add) modal
  const [presetManagerOpen, setPresetManagerOpen] = useState(false);
  const [draftPresets, setDraftPresets] = useState<DraftPresetRow[]>([
    createBlankPresetRow(0),
    createBlankPresetRow(1),
  ]);

  // Auto-fill Guide & Tools modal
  const [guideOpen, setGuideOpen] = useState(false);

  // Agency contacts modal
  const [contactModal, setContactModal] = useState<{
    company: Company;
    dept: AgencyContactDepartment;
  } | null>(null);

  const contactCountByCompany = useMemo(() => {
    const map = new Map<string, number>();
    agencyContacts.forEach((ct) => {
      map.set(ct.companyId, (map.get(ct.companyId) || 0) + 1);
    });
    return map;
  }, [agencyContacts]);

  const categoryToDept = (cat: PortalCategory): AgencyContactDepartment => {
    if (cat === 'BHXH') return 'CAN_BO_BHXH';
    if (cat === 'THUE_DVC') return 'CAN_BO_THUE';
    if (cat === 'HDDT_TCT' || cat === 'HD_BAN_RA') return 'HO_TRO_HDDT';
    if (cat === 'PHAN_MEM_KT') return 'HO_TRO_PM';
    return 'KHAC';
  };

  const scopedCompanies = useMemo(
    () =>
      companies.filter(
        (c) => c.entityType === entityScope && c.status !== 'HET_HOP_DONG'
      ),
    [companies, entityScope]
  );

  const compMap = useMemo(
    () => new Map(scopedCompanies.map((c) => [c.id, c])),
    [scopedCompanies]
  );

  const scopedPortals = useMemo(
    () => portalCredentials.filter((p) => compMap.has(p.companyId)),
    [portalCredentials, compMap]
  );

  const activePortal = useMemo(
    () => scopedPortals.find((p) => p.id === activePortalId) || null,
    [scopedPortals, activePortalId]
  );

  const portalsByCompany = useMemo(() => {
    const map = new Map<string, PortalCredential[]>();
    scopedPortals.forEach((p) => {
      if (catFilter !== 'ALL' && p.category !== catFilter) return;
      const list = map.get(p.companyId) || [];
      list.push(p);
      map.set(p.companyId, list);
    });
    return map;
  }, [scopedPortals, catFilter]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedCompanies.filter((c) => {
      const compPortals = portalsByCompany.get(c.id) || [];
      if (catFilter !== 'ALL' && compPortals.length === 0) return false;
      if (!q) return true;
      const portalMatch = compPortals.some(
        (p) =>
          p.portalName.toLowerCase().includes(q) ||
          p.url.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q)
      );
      return (
        c.name.toLowerCase().includes(q) ||
        c.internalCode.toLowerCase().includes(q) ||
        c.taxCode.toLowerCase().includes(q) ||
        portalMatch
      );
    });
  }, [scopedCompanies, portalsByCompany, catFilter, search]);

  const paginatedCompanies = useMemo(
    () => paginateSlice(filteredCompanies, currentPage, pageSize),
    [filteredCompanies, currentPage, pageSize]
  );

  const copyValue = async (val: string, label: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast(`Đã sao chép ${label}`);
    } catch {
      showToast('Trình duyệt chặn sao chép tự động');
    }
  };

  const openCreate = (companyId = '') => {
    const comp = compMap.get(companyId || scopedCompanies[0]?.id || '');
    setEditing(null);
    setForm({
      ...emptyPortal(companyId || scopedCompanies[0]?.id || ''),
      responsibleStaffName: comp?.assignedStaffName || '',
      performerNames: comp?.performerNames || [],
    });
    setModalOpen(true);
  };

  const openEdit = (p: PortalCredential) => {
    setEditing(p);
    setForm({
      companyId: p.companyId,
      category: p.category,
      portalName: p.portalName,
      url: p.url,
      username: p.username,
      password: p.password,
      pinCode: p.pinCode,
      softwareVersion: p.softwareVersion,
      dataFileName: p.dataFileName,
      contactInfo: p.contactInfo,
      responsibleStaffName: p.responsibleStaffName || '',
      performerNames: p.performerNames || [],
      colorHex: p.colorHex || '',
      note: p.note,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyId || !form.portalName.trim()) return;
    const compName = compMap.get(form.companyId)?.name || '';
    if (editing) {
      await updatePortalCredential(editing.id, form, compName);
    } else {
      await createPortalCredential(form, compName);
    }
    setModalOpen(false);
  };

  const handleSaveBatchPresets = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = draftPresets
      .filter((r) => r.label.trim() || r.portalName.trim())
      .map((r) => ({
        label: (r.label || r.portalName).trim(),
        portalName: (r.portalName || r.label).trim(),
        category: r.category,
        urlTemplate: r.urlTemplate.trim(),
        colorHex: r.colorHex,
        bgTint: r.bgTint,
        note: r.note.trim(),
      }));
    if (valid.length === 0) {
      showToast('Vui lòng nhập ít nhất 1 nhà cung cấp.');
      return;
    }
    await savePortalPresets(valid);
    setDraftPresets([createBlankPresetRow(0), createBlankPresetRow(1)]);
  };

  const handleExportChromeCsv = async () => {
    exportChromePasswordsCsv(scopedPortals, compMap);
    await recordLog(
      'TRANG_TRUY_CAP',
      'TRICH_XUAT',
      `Xuất ${scopedPortals.length} tài khoản trang truy cập ra CSV chuẩn Chrome Password Manager`
    );
    showToast('Đã tải file CSV nạp mật khẩu tự động vào Chrome / Edge');
  };

  const activeCompany = activePortal ? compMap.get(activePortal.companyId) : null;
  const activeProvider = activePortal ? detectProvider(activePortal.url, activePortal.portalName) : null;
  const activeSafeUrl = activePortal ? normalizePortalUrl(activePortal.url) : '';
  const activeAutofillUrl = activePortal
    ? buildExtensionLaunchUrl(activePortal, activeCompany?.taxCode || '')
    : '';

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm đơn vị, MST, MISA, Viettel, VNPT..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value as typeof catFilter);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Nhóm trang: Tất cả</option>
            {(Object.keys(PORTAL_CATEGORY_LABELS) as PortalCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {PORTAL_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canAdd && (
            <button
              type="button"
              onClick={() => setPresetManagerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Settings2 className="w-4 h-4" />
              Kho nhà cung cấp ({portalPresets.length})
            </button>
          )}

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4" />
            Hướng dẫn tự điền TK/MK
          </button>

          {canAdd && (
            <button
              type="button"
              onClick={() => openCreate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Thêm link trang
            </button>
          )}
        </div>
      </div>

      {/* Link-First Table by Company with Distinct Website Color Coding */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 bg-slate-50/70">
          <span>
            Mỗi website / nhà cung cấp được tô màu phân biệt riêng. Nhấn trực tiếp vào từng link để hiện Tài khoản, Mật khẩu, PIN CKS & mở trang.
          </span>
          <span className="font-bold tabular-nums">{scopedPortals.length} link đã lưu</span>
        </div>

        {paginatedCompanies.length === 0 ? (
          <div className="p-10 text-center text-base text-slate-500">
            Chưa có đơn vị nào trong phân hệ này hoặc không khớp từ khóa tìm kiếm.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 font-bold text-center w-14">STT</th>
                  <th className="px-3 py-3 font-bold min-w-[230px]">Đơn vị / Mã số thuế</th>
                  <th className="px-3 py-3 font-bold">
                    Các trang truy cập (Màu riêng theo từng Website / Nhà cung cấp)
                  </th>
                  <th className="px-3 py-3 font-bold text-right w-32">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedCompanies.map((comp, idx) => {
                  const list = portalsByCompany.get(comp.id) || [];
                  return (
                    <tr
                      key={comp.id}
                      className={`transition-colors ${
                        idx % 2 === 0 ? 'bg-white hover:bg-blue-50/30' : 'bg-slate-50/60 hover:bg-blue-50/40'
                      }`}
                    >
                      <td className="px-3 py-3 text-center font-bold tabular-nums text-slate-600 align-top">
                        {comp.orderIndex}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <button
                          type="button"
                          onClick={() => onInspectCompany(comp)}
                          className="text-left font-bold text-slate-900 hover:text-blue-700 text-base"
                        >
                          {comp.internalCode} · {comp.name}
                        </button>
                        <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                          MST: {comp.taxCode || '—'} · Phụ trách: {comp.assignedStaffName || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        {list.length === 0 ? (
                          <span className="text-slate-400 italic">Chưa gắn link trang truy cập</span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {list.map((p) => {
                              const style = resolvePortalStyle(
                                p.portalName,
                                p.url,
                                p.category,
                                portalPresets,
                                p.colorHex
                              );
                              const isSelected = activePortalId === p.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    setActivePortalId(p.id);
                                    setShowPassInDrawer(false);
                                  }}
                                  style={
                                    isSelected
                                      ? {
                                          backgroundColor: style.colorHex,
                                          borderColor: style.colorHex,
                                          color: '#ffffff',
                                        }
                                      : {
                                          backgroundColor: style.bgTint,
                                          borderColor: `${style.colorHex}55`,
                                          color: style.colorHex,
                                        }
                                  }
                                  className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-bold transition-all text-left cursor-pointer shadow-2xs"
                                >
                                  <span
                                    style={{
                                      backgroundColor: isSelected ? '#ffffff' : style.colorHex,
                                    }}
                                    className="w-2 h-2 rounded-full shrink-0"
                                  />
                                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                                  <span className="underline underline-offset-2">{p.portalName}</span>
                                  {p.responsibleStaffName && (
                                    <span className="text-xs font-normal opacity-80">
                                      ({p.responsibleStaffName})
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setContactModal({
                                company: comp,
                                dept: catFilter === 'ALL' ? 'CAN_BO_BHXH' : categoryToDept(catFilter),
                              })
                            }
                            title="Cán bộ Thuế, BHXH, Hỗ trợ HĐĐT & Phần mềm"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>CBQL</span>
                            {(contactCountByCompany.get(comp.id) || 0) > 0 && (
                              <span className="font-bold tabular-nums">
                                ({contactCountByCompany.get(comp.id)})
                              </span>
                            )}
                          </button>
                          {canAdd && (
                            <button
                              type="button"
                              onClick={() => openCreate(comp.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-md"
                            >
                              <Plus className="w-3.5 h-3.5" /> Link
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
        )}

        <PaginationBar
          totalItems={filteredCompanies.length}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
          itemLabel="đơn vị"
        />
      </div>

      {/* Shared Provider Catalog Manager Modal (Add Multiple Providers at Once) */}
      {presetManagerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setPresetManagerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Kho mẫu nhà cung cấp phổ biến dùng chung ({portalPresets.length} mẫu)
                </h3>
                <p className="text-sm text-slate-600">
                  Thêm một hoặc nhiều nhà cung cấp cùng lúc vào kho dùng chung cho toàn bộ nhân viên khi chọn nhanh link truy cập.
                </p>
              </div>
              <button type="button" onClick={() => setPresetManagerOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Batch Add Form */}
              <form
                onSubmit={handleSaveBatchPresets}
                className="border border-blue-200 bg-blue-50/50 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-blue-950">
                    Thêm nhiều nhà cung cấp mới vào kho dùng chung
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftPresets((prev) => [
                        ...prev,
                        createBlankPresetRow(prev.length),
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 text-xs font-bold text-blue-800 bg-white border border-blue-300 rounded-lg hover:bg-blue-50"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm dòng nhập
                  </button>
                </div>

                <div className="space-y-2">
                  {draftPresets.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-lg border border-blue-100 text-sm"
                    >
                      <input
                        type="text"
                        placeholder="Tên nút chọn nhanh * (VD: Viettel S-Invoice)"
                        value={row.label}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDraftPresets((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    label: v,
                                    portalName: item.portalName || v,
                                  }
                                : item
                            )
                          );
                        }}
                        className="md:col-span-3 px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                      <select
                        value={row.category}
                        onChange={(e) =>
                          setDraftPresets((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, category: e.target.value as PortalCategory }
                                : item
                            )
                          )
                        }
                        className="md:col-span-2 px-2 py-1.5 border border-slate-300 rounded-md bg-white"
                      >
                        {(Object.keys(PORTAL_CATEGORY_LABELS) as PortalCategory[]).map((cat) => (
                          <option key={cat} value={cat}>
                            {PORTAL_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="URL mẫu (có thể chứa [MST])"
                        value={row.urlTemplate}
                        onChange={(e) =>
                          setDraftPresets((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, urlTemplate: e.target.value } : item
                            )
                          )
                        }
                        className="md:col-span-4 px-2.5 py-1.5 border border-slate-300 rounded-md"
                      />
                      <div className="md:col-span-2 flex items-center gap-1 flex-wrap">
                        {PORTAL_COLORS.slice(0, 6).map((sw) => (
                          <button
                            key={sw.colorHex}
                            type="button"
                            onClick={() =>
                              setDraftPresets((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, colorHex: sw.colorHex, bgTint: sw.bgTint }
                                    : item
                                )
                              )
                            }
                            style={{ backgroundColor: sw.colorHex }}
                            className={`w-5 h-5 rounded border-2 ${
                              row.colorHex === sw.colorHex
                                ? 'border-slate-900 scale-110'
                                : 'border-white'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="md:col-span-1 text-right">
                        {draftPresets.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftPresets((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    <Plus className="w-4 h-4" /> Lưu tất cả vào kho dùng chung
                  </button>
                </div>
              </form>

              {/* Current Shared Catalog Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Tên mẫu & Màu sắc</th>
                      <th className="px-3 py-2.5 font-bold">Nhóm trang</th>
                      <th className="px-3 py-2.5 font-bold">Đường dẫn mẫu</th>
                      <th className="px-3 py-2.5 font-bold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {portalPresets.map((pr: PortalPreset) => (
                      <tr key={pr.id} style={{ backgroundColor: pr.bgTint }}>
                        <td className="px-3 py-2.5">
                          <span
                            style={{ backgroundColor: pr.colorHex, color: '#ffffff' }}
                            className="px-2.5 py-0.5 rounded font-bold text-sm"
                          >
                            {pr.label}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 font-medium">
                          {PORTAL_CATEGORY_LABELS[pr.category]}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 break-all">{pr.urlTemplate}</td>
                        <td className="px-3 py-2.5 text-right">
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => deletePortalPreset(pr.id)}
                              className="p-1 text-red-600 hover:bg-red-50 rounded"
                              title="Xóa mẫu nhà cung cấp"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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

      {/* Quick-View Credential & Auto-fill Drawer */}
      {activePortal && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setActivePortalId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm text-slate-500 font-medium">
                  {activeCompany?.internalCode} · {activeCompany?.name}
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5 truncate">
                  {activePortal.portalName}
                </h3>
                <div className="text-sm text-slate-600 mt-0.5">
                  {PORTAL_CATEGORY_LABELS[activePortal.category]}
                  {activeProvider ? ` · ${activeProvider.label}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivePortalId(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
              {/* Direct Links */}
              <div className="space-y-2">
                <div className="font-bold text-slate-700">Đường dẫn truy cập</div>
                {activeSafeUrl ? (
                  <div className="space-y-2">
                    <div className="text-blue-800 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 break-all">
                      {activeSafeUrl}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={activeSafeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        Mở trang ngay
                      </a>
                      <a
                        href={activeAutofillUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                      >
                        <Wand2 className="w-4 h-4" />
                        Mở & Tự điền (Extension)
                      </a>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-400">Chưa nhập đường dẫn URL.</p>
                )}
              </div>

              {/* Staff Lead / Performers */}
              {(activePortal.responsibleStaffName ||
                (activePortal.performerNames || []).length > 0) && (
                <div className="p-3 bg-blue-50/50 border border-blue-200 rounded-lg text-sm space-y-1">
                  {activePortal.responsibleStaffName && (
                    <div>
                      <strong>Người phụ trách:</strong> {activePortal.responsibleStaffName}
                    </div>
                  )}
                  {(activePortal.performerNames || []).length > 0 && (
                    <div>
                      <strong>Người thực hiện:</strong> {activePortal.performerNames?.join(', ')}
                    </div>
                  )}
                </div>
              )}

              {/* Credentials Box */}
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                {activeCompany?.taxCode && (
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-slate-500">Mã số thuế</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                        {activeCompany.taxCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue(activeCompany.taxCode, 'Mã số thuế')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md font-semibold"
                    >
                      <Copy className="w-4 h-4" /> Chép
                    </button>
                  </div>
                )}

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-slate-500">Tên đăng nhập</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5 break-all">
                      {activePortal.username || '—'}
                    </div>
                  </div>
                  {activePortal.username && (
                    <button
                      type="button"
                      onClick={() => copyValue(activePortal.username, 'Tên đăng nhập')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md font-semibold shrink-0"
                    >
                      <Copy className="w-4 h-4" /> Chép
                    </button>
                  )}
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-slate-500">Mật khẩu</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5 break-all">
                      {activePortal.password
                        ? showPassInDrawer
                          ? activePortal.password
                          : '••••••••••••'
                        : '—'}
                    </div>
                  </div>
                  {activePortal.password && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowPassInDrawer((v) => !v)}
                        className="p-1.5 text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md"
                      >
                        {showPassInDrawer ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyValue(activePortal.password, 'Mật khẩu')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md font-semibold"
                      >
                        <Copy className="w-4 h-4" /> Chép
                      </button>
                    </div>
                  )}
                </div>

                {activePortal.pinCode && (
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-slate-500">Mã PIN Chữ ký số (CKS)</div>
                      <div className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                        {activePortal.pinCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyValue(activePortal.pinCode, 'Mã PIN CKS')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md font-semibold"
                    >
                      <Copy className="w-4 h-4" /> Chép
                    </button>
                  </div>
                )}
              </div>

              {(activePortal.softwareVersion ||
                activePortal.dataFileName ||
                activePortal.contactInfo ||
                activePortal.note) && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-slate-700">
                  {activePortal.softwareVersion && (
                    <div>
                      <strong className="text-slate-900">Phiên bản PM:</strong>{' '}
                      {activePortal.softwareVersion}
                    </div>
                  )}
                  {activePortal.dataFileName && (
                    <div>
                      <strong className="text-slate-900">Tên tệp dữ liệu:</strong>{' '}
                      {activePortal.dataFileName}
                    </div>
                  )}
                  {activePortal.contactInfo && (
                    <div>
                      <strong className="text-slate-900">Email / SĐT đăng ký:</strong>{' '}
                      {activePortal.contactInfo}
                    </div>
                  )}
                  {activePortal.note && (
                    <div>
                      <strong className="text-slate-900">Ghi chú:</strong> {activePortal.note}
                    </div>
                  )}
                </div>
              )}

              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                    <Code2 className="w-4 h-4 text-blue-600" />
                    Lệnh tự điền nhanh (F12 Console)
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyValue(
                        buildConsoleAutofillScript(activePortal, activeCompany?.taxCode || ''),
                        'lệnh tự động điền'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                  >
                    <Copy className="w-3.5 h-3.5" /> Chép lệnh
                  </button>
                </div>
                <p className="text-slate-600 leading-relaxed text-xs">
                  Mở trang đăng nhập, nhấn F12 → tab Console → dán lệnh vừa chép và nhấn Enter để tự điền ngay.
                </p>
              </div>

              {activeCompany && (
                <div className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div className="text-sm text-indigo-950">
                    <div className="font-bold">Cán bộ quản lý & Hỗ trợ</div>
                    <div className="text-indigo-700 text-xs mt-0.5">
                      Xem SĐT, Zalo cán bộ Thuế, BHXH, HĐĐT của đơn vị này
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setContactModal({
                        company: activeCompany,
                        dept: categoryToDept(activePortal.category),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-indigo-800 bg-white hover:bg-indigo-100 border border-indigo-300 rounded-lg shrink-0"
                  >
                    <UserCheck className="w-4 h-4" />
                    Mở danh bạ ({contactCountByCompany.get(activeCompany.id) || 0})
                  </button>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between gap-2">
              {canDelete ? (
                <button
                  type="button"
                  onClick={async () => {
                    await deletePortalCredential(activePortal.id, activeCompany?.name || '');
                    setActivePortalId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                  Xóa link
                </button>
              ) : (
                <span />
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => openEdit(activePortal)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                >
                  <Edit3 className="w-4 h-4" />
                  Sửa TK / Mật khẩu
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Auto-Fill Guide & Tools Modal */}
      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/45"
            onClick={() => setGuideOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-700" />
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Hướng dẫn Tự động điền Tài khoản & Mật khẩu
                  </h3>
                  <p className="text-sm text-slate-500">
                    Áp dụng cho MISA Meinvoice, Viettel S-Invoice, VNPT Invoice, EasyInvoice, Thuế DVC, HĐĐT TCT
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm text-slate-700">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <KeyRound className="w-4 h-4 text-blue-600" />
                    Cách 1: Nạp vào Chrome / Edge Password Manager
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Xuất toàn bộ tài khoản/mật khẩu ra file CSV chuẩn Google Chrome rồi nhập vào chrome://password-manager/settings.
                  </p>
                  <button
                    type="button"
                    onClick={handleExportChromeCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    <Download className="w-4 h-4" />
                    Xuất CSV nạp Chrome ({scopedPortals.length} TK)
                  </button>
                </div>

                <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <Wand2 className="w-4 h-4 text-emerald-700" />
                    Cách 2: Extension Chrome AccWork AutoFill
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Tải 2 file dưới vào chung 1 thư mục, mở chrome://extensions → Developer mode → Load unpacked.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile('manifest.json', CHROME_EXTENSION_MANIFEST);
                        showToast('Đã tải manifest.json');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg"
                    >
                      <Download className="w-4 h-4" />
                      1. Tải manifest.json
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile('content.js', CHROME_EXTENSION_CONTENT_JS);
                        showToast('Đã tải content.js');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg"
                    >
                      <Download className="w-4 h-4" />
                      2. Tải content.js
                    </button>
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-bold">Nhà cung cấp</th>
                      <th className="px-3 py-2 font-bold">Nhận diện Link</th>
                      <th className="px-3 py-2 font-bold">Lưu ý kỹ thuật</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {PROVIDER_PRESETS.map((pr) => (
                      <tr key={pr.id}>
                        <td className="px-3 py-2 font-bold text-slate-900">{pr.label}</td>
                        <td className="px-3 py-2 text-blue-700">{pr.urlMatches.join(', ')}</td>
                        <td className="px-3 py-2 text-slate-600">{pr.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="px-4 py-2 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Portal Modal (Uses Shared portalPresets + Batch Add Button + Staff Lead/Performers) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editing ? 'Cập nhật thông tin trang truy cập' : 'Thêm link trang truy cập mới'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-4 text-sm">
              {/* Shared Quick Provider Presets */}
              {!editing && (
                <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-800">
                      Chọn nhanh mẫu nhà cung cấp phổ biến (Kho dùng chung):
                    </span>
                    <button
                      type="button"
                      onClick={() => setPresetManagerOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Thêm nhiều NCC vào kho dùng chung
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {portalPresets.map((pr) => {
                      const pickedComp = compMap.get(form.companyId);
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              category: pr.category,
                              portalName: pr.portalName || pr.label,
                              url: pr.urlTemplate.replace(
                                '[MST]',
                                pickedComp?.taxCode || '0700xxxxxx'
                              ),
                              colorHex: pr.colorHex,
                              username: prev.username || pickedComp?.taxCode || '',
                            }))
                          }
                          style={{
                            backgroundColor: pr.bgTint,
                            borderColor: `${pr.colorHex}55`,
                            color: pr.colorHex,
                          }}
                          className="px-2.5 py-1 text-xs font-bold border rounded-md hover:opacity-90"
                        >
                          <Globe className="w-3 h-3 inline mr-1" />
                          {pr.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Đơn vị áp dụng *
                  </label>
                  <select
                    required
                    disabled={Boolean(editing)}
                    value={form.companyId}
                    onChange={(e) => setForm({ ...form, companyId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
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
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Nhóm trang
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const cat = e.target.value as PortalCategory;
                      const preset = CATEGORY_PRESETS[cat];
                      setForm({
                        ...form,
                        category: cat,
                        portalName: editing ? form.portalName : preset.name,
                        url: editing ? form.url : preset.url,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    {(Object.keys(PORTAL_CATEGORY_LABELS) as PortalCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {PORTAL_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Tên hiển thị link *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    placeholder="VD: MISA Meinvoice, Viettel S-Invoice..."
                    value={form.portalName}
                    onChange={(e) => setForm({ ...form, portalName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Đường dẫn URL
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    placeholder="https://..."
                    value={form.url}
                    onChange={(e) => setForm({ ...form, url: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Tên đăng nhập
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Mật khẩu</label>
                  <input
                    type="text"
                    maxLength={200}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Mã PIN CKS
                  </label>
                  <input
                    type="text"
                    maxLength={64}
                    value={form.pinCode}
                    onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <StaffAssignmentFields
                staff={staff}
                responsibleName={form.responsibleStaffName || ''}
                performerNames={form.performerNames || []}
                onChangeResponsible={(name) => setForm({ ...form, responsibleStaffName: name })}
                onChangePerformers={(names) => setForm({ ...form, performerNames: names })}
                compact
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Phiên bản PM (ASP, 2023 R23...)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.softwareVersion}
                    onChange={(e) => setForm({ ...form, softwareVersion: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Tên tệp dữ liệu kế toán
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={form.dataFileName}
                    onChange={(e) => setForm({ ...form, dataFileName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Email / SĐT đăng ký
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={form.contactInfo}
                    onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Ghi chú</label>
                  <input
                    type="text"
                    maxLength={500}
                    value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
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
                  Lưu link trang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Agency Contacts Modal */}
      <AgencyContactsModal
        company={contactModal?.company || null}
        defaultDepartment={contactModal?.dept || 'CAN_BO_BHXH'}
        onClose={() => setContactModal(null)}
      />
    </div>
  );
};
