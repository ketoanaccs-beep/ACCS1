import React, { useMemo, useState } from 'react';
import {
  ClipboardPaste,
  Copy,
  Edit3,
  Image as ImageIcon,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AGENCY_CONTACT_DEPT_LABELS,
  AgencyContact,
  AgencyContactDepartment,
  Company,
} from '../types/models';
import { CreateAgencyContactInput, useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import { compressImageToDataUrl } from '../utils/imageCompress';

interface AgencyContactsModalProps {
  company: Company | null;
  defaultDepartment?: AgencyContactDepartment;
  onClose: () => void;
}

const DEPARTMENTS: AgencyContactDepartment[] = [
  'CAN_BO_THUE',
  'CAN_BO_BHXH',
  'HO_TRO_HDDT',
  'CAN_BO_NGAN_HANG',
  'HO_TRO_PM',
  'KHAC',
];

const emptyContact = (
  companyId: string,
  dept: AgencyContactDepartment
): CreateAgencyContactInput => ({
  companyId,
  department: dept,
  roleLabel: '',
  fullName: '',
  phone: '',
  zaloName: '',
  zaloImageDataUrl: '',
  note: '',
});

export const AgencyContactsModal: React.FC<AgencyContactsModalProps> = ({
  company,
  defaultDepartment = 'CAN_BO_THUE',
  onClose,
}) => {
  const {
    agencyContacts,
    createAgencyContact,
    updateAgencyContact,
    deleteAgencyContact,
    showToast,
  } = useWorkspace();
  const { canAdd, canEdit, canDelete } = useAuth();

  const [filterDept, setFilterDept] = useState<'ALL' | AgencyContactDepartment>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AgencyContact | null>(null);
  const [form, setForm] = useState<CreateAgencyContactInput>(
    emptyContact(company?.id || '', defaultDepartment)
  );
  const [saving, setSaving] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const compContacts = useMemo(() => {
    if (!company) return [];
    return agencyContacts.filter((c) => c.companyId === company.id);
  }, [agencyContacts, company]);

  const filteredContacts = useMemo(() => {
    if (filterDept === 'ALL') return compContacts;
    return compContacts.filter((c) => c.department === filterDept);
  }, [compContacts, filterDept]);

  if (!company) return null;

  const openAdd = () => {
    setEditing(null);
    setForm(
      emptyContact(
        company.id,
        filterDept !== 'ALL' ? filterDept : defaultDepartment
      )
    );
    setFormOpen(true);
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
    setFormOpen(true);
  };

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setForm((prev) => ({ ...prev, zaloImageDataUrl: compressed.dataUrl }));
      showToast('Đã tải ảnh chụp Zalo thành công');
    } catch {
      showToast('Không thể nén ảnh này, vui lòng chọn ảnh khác.');
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          await handleImageFile(file);
          return;
        }
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateAgencyContact(editing.id, form, company.name);
      } else {
        await createAgencyContact(form, company.name);
      }
      setFormOpen(false);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const copyText = (val: string, label: string) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    showToast(`Đã sao chép ${label}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
              <span>{company.internalCode}</span>
              <span>·</span>
              <span>MST {company.taxCode || '—'}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 truncate mt-0.5">
              Cán bộ quản lý & Người hướng dẫn — {company.name}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canAdd && !formOpen && (
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm cán bộ / hướng dẫn
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Department Filter Strip */}
        <div className="px-6 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setFilterDept('ALL')}
            className={`px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
              filterDept === 'ALL'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Tất cả ({compContacts.length})
          </button>
          {DEPARTMENTS.map((dept) => {
            const count = compContacts.filter((c) => c.department === dept).length;
            return (
              <button
                key={dept}
                type="button"
                onClick={() => setFilterDept(dept)}
                className={`px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                  filterDept === dept
                    ? 'bg-blue-700 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {AGENCY_CONTACT_DEPT_LABELS[dept]} {count > 0 ? `(${count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Add / Edit Form */}
          {formOpen && (
            <form
              onSubmit={handleSubmit}
              onPaste={handlePaste}
              className="border border-blue-200 bg-blue-50/30 rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  {editing ? 'Chỉnh sửa thông tin cán bộ / người hướng dẫn' : 'Thêm cán bộ quản lý / người hướng dẫn'}
                </h4>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Cơ quan / Mảng phụ trách *
                  </label>
                  <select
                    value={form.department}
                    onChange={(e) =>
                      setForm({ ...form, department: e.target.value as AgencyContactDepartment })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {AGENCY_CONTACT_DEPT_LABELS[dept]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Vai trò / Đội quản lý cụ thể
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="VD: Chuyên quản đội Thuế số 2, Cán bộ thu BHXH, Kỹ thuật MISA..."
                    value={form.roleLabel}
                    onChange={(e) => setForm({ ...form, roleLabel: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Họ tên cán bộ / người hướng dẫn *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="VD: Nguyễn Văn Hùng"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="0912 345 678"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tên Zalo
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="VD: Hùng Thuế Hà Nam"
                    value={form.zaloName}
                    onChange={(e) => setForm({ ...form, zaloName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                </div>
              </div>

              {/* Zalo Screenshot Paste or Upload */}
              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">
                  Ảnh chụp Zalo / Mã QR Zalo (Dán Ctrl+V trực tiếp hoặc Tải ảnh lên)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-dashed border-slate-300 rounded-lg p-3.5 bg-white">
                  <div className="flex items-center gap-2 text-slate-600">
                    <ClipboardPaste className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      Chụp màn hình trang Zalo cán bộ rồi nhấn{' '}
                      <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded font-mono text-[10px]">
                        Ctrl+V
                      </kbd>{' '}
                      ngay tại khung này, hoặc bấm chọn tệp ảnh từ máy.
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Tải ảnh lên
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImageFile(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {form.zaloImageDataUrl && (
                  <div className="flex items-start gap-3 pt-1">
                    <div className="relative w-44 h-28 border border-slate-200 rounded-lg overflow-hidden bg-slate-100">
                      <img
                        src={form.zaloImageDataUrl}
                        alt="Ảnh chụp Zalo"
                        className="w-full h-full object-cover cursor-pointer"
                        onClick={() => setLightboxUrl(form.zaloImageDataUrl)}
                      />
                      <button
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, zaloImageDataUrl: '' }))}
                        className="absolute top-1 right-1 p-1 bg-slate-900/75 text-white rounded-full hover:bg-red-600"
                        title="Xóa ảnh"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-500 pt-1">
                      Ảnh đã được tự động nén gọn để lưu trữ trên hệ thống. Bấm vào ảnh để phóng to.
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú thêm</label>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="VD: Liên hệ giờ hành chính, gửi hồ sơ bản mềm trước qua Zalo..."
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-3.5 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg"
                >
                  {saving ? 'Đang lưu...' : editing ? 'Lưu cập nhật' : 'Lưu cán bộ'}
                </button>
              </div>
            </form>
          )}

          {/* Contact Cards List */}
          {filteredContacts.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <UserCheck className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                Chưa có thông tin cán bộ quản lý / người hướng dẫn nào.
              </p>
              <p className="text-xs text-slate-500">
                Lưu tên, SĐT, tên Zalo và ảnh chụp Zalo của cán bộ Thuế, BHXH, hỗ trợ hóa đơn điện tử, ngân hàng... để cả nhóm tra cứu nhanh.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredContacts.map((ct) => (
                <div
                  key={ct.id}
                  className="border border-slate-200 rounded-xl p-4 bg-white flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold text-blue-700">
                          {AGENCY_CONTACT_DEPT_LABELS[ct.department]}
                          {ct.roleLabel ? ` · ${ct.roleLabel}` : ''}
                        </div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {ct.fullName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(ct)}
                            className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                            title="Chỉnh sửa"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => deleteAgencyContact(ct.id, company.name)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                            title="Xóa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 font-mono">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {ct.phone || 'Chưa có SĐT'}
                        </span>
                        {ct.phone && (
                          <button
                            type="button"
                            onClick={() => copyText(ct.phone, 'số điện thoại')}
                            className="text-slate-400 hover:text-blue-700"
                            title="Sao chép SĐT"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5">
                        <span className="inline-flex items-center gap-1.5 text-slate-700">
                          <MessageCircle className="w-3.5 h-3.5 text-blue-500" />
                          <span>Zalo: <strong>{ct.zaloName || '—'}</strong></span>
                        </span>
                        {ct.zaloName && (
                          <button
                            type="button"
                            onClick={() => copyText(ct.zaloName, 'tên Zalo')}
                            className="text-slate-400 hover:text-blue-700"
                            title="Sao chép tên Zalo"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {ct.zaloImageDataUrl ? (
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(ct.zaloImageDataUrl)}
                        className="group relative w-full h-36 border border-slate-200 rounded-lg overflow-hidden bg-slate-100 block text-left"
                      >
                        <img
                          src={ct.zaloImageDataUrl}
                          alt={`Ảnh Zalo ${ct.fullName}`}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                        />
                        <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 text-[10px] font-medium bg-slate-900/75 text-white rounded">
                          Bấm xem ảnh Zalo
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pt-0.5">
                        <ImageIcon className="w-3.5 h-3.5" />
                        Chưa đính kèm ảnh chụp Zalo
                      </div>
                    )}

                    {ct.note && (
                      <p className="text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                        {ct.note}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-6"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Ảnh chụp Zalo phóng to"
            className="max-w-full max-h-[88vh] rounded-lg border border-white/15 object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
