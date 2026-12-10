import React, { useState } from 'react';
import {
  Building2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Landmark,
  ListTodo,
  Phone,
  Printer,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AGENCY_CONTACT_DEPT_LABELS,
  COMPANY_STATUS_LABELS,
  Company,
  LOAN_STATUS_LABELS,
  PORTAL_CATEGORY_LABELS,
  TASK_STATUS_LABELS,
} from '../types/models';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { exportCompanyWorkbook } from '../utils/exportCompany';

interface CompanyExportDrawerProps {
  company: Company | null;
  onClose: () => void;
}

export const CompanyExportDrawer: React.FC<CompanyExportDrawerProps> = ({
  company,
  onClose,
}) => {
  const {
    taxTypes,
    taxFilings,
    bankAccounts,
    portalCredentials,
    dataEntries,
    dailyTasks,
    agencyContacts,
    recordLog,
    showToast,
  } = useWorkspace();

  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  if (!company) return null;

  const compFilings = taxFilings.filter((f) => f.companyId === company.id);
  const compBanks = bankAccounts.filter((b) => b.companyId === company.id);
  const compPortals = portalCredentials.filter((p) => p.companyId === company.id);
  const compEntries = dataEntries.filter((e) => e.companyId === company.id);
  const compTasks = dailyTasks.filter((t) => t.companyId === company.id);
  const compContacts = agencyContacts.filter((ct) => ct.companyId === company.id);
  const taxMap = new Map(taxTypes.map((t) => [t.id, t]));

  const handleExportExcel = async () => {
    exportCompanyWorkbook({
      company,
      taxTypes,
      taxFilings,
      bankAccounts,
      portals: portalCredentials,
      dataEntries,
      tasks: dailyTasks,
      agencyContacts,
    });
    await recordLog(
      'CONG_TY',
      'TRICH_XUAT',
      `Trích xuất toàn bộ hồ sơ Excel công ty ${company.internalCode} — ${company.name}`,
      company.id,
      company.name
    );
    showToast(`Đã tải file Excel hồ sơ ${company.internalCode}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-3xl bg-white h-full border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-mono">
              <span>STT #{company.orderIndex}</span>
              <span>·</span>
              <span>{company.internalCode}</span>
              <span>·</span>
              <span>MST {company.taxCode || 'Chưa có'}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 truncate mt-0.5">
              {company.name}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              In
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* General Info */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Building2 className="w-4 h-4 text-blue-600" />
              Thông tin tổng quan
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border border-slate-200 rounded-lg p-4 bg-slate-50/50 text-xs">
              <div>
                <div className="text-slate-500">Loại hình</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {company.entityType === 'DOANH_NGHIEP' ? 'Doanh nghiệp' : 'Hộ kinh doanh'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Kỳ kê khai</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {company.filingFrequency === 'THANG' ? 'Kê khai theo Tháng' : 'Kê khai theo Quý'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Nhân viên phụ trách</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {company.assignedStaffName || 'Chưa phân công'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Trạng thái</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {COMPANY_STATUS_LABELS[company.status]}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Hồ sơ vay</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {company.hasLoan ? LOAN_STATUS_LABELS[company.loanDocStatus] : 'Không vay'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Đối chiếu công nợ</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {company.debtReconciliationSent ? 'Đã gửi khách' : 'Chưa gửi khách'}
                </div>
              </div>
            </div>
            {(company.loanNote || company.debtNote || company.notes) && (
              <div className="text-xs text-slate-600 space-y-1 border-t border-slate-100 pt-2">
                {company.loanNote && (
                  <p>
                    <span className="font-semibold text-slate-800">Ghi chú vay:</span> {company.loanNote}
                  </p>
                )}
                {company.debtNote && (
                  <p>
                    <span className="font-semibold text-slate-800">Đối chiếu công nợ:</span> {company.debtNote}
                  </p>
                )}
                {company.notes && (
                  <p>
                    <span className="font-semibold text-slate-800">Ghi chú chung:</span> {company.notes}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 1. Tax Filings */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ClipboardCheck className="w-4 h-4 text-blue-600" />
                1. Kê khai thuế ({compFilings.length} bản ghi)
              </div>
            </div>
            {compFilings.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có bản ghi kê khai thuế nào.</p>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-medium">Kỳ</th>
                      <th className="px-3 py-2 font-medium">Loại tờ khai</th>
                      <th className="px-3 py-2 font-medium">Tiến độ</th>
                      <th className="px-3 py-2 font-medium">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {compFilings.map((f) => (
                      <tr key={f.id}>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-900">
                          {f.periodKey}/{f.year}
                        </td>
                        <td className="px-3 py-2 text-slate-800">
                          {taxMap.get(f.taxTypeId)?.code || f.taxTypeId}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`font-medium ${
                              f.accepted
                                ? 'text-emerald-700'
                                : f.submittedPending
                                ? 'text-amber-700'
                                : f.hasToKhai
                                ? 'text-blue-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {f.accepted
                              ? 'Đã chấp nhận'
                              : f.submittedPending
                              ? 'Đã nộp chưa chấp nhận'
                              : f.hasToKhai
                              ? 'Đã có tờ khai'
                              : f.hasBangKe
                              ? 'Đã có bảng kê'
                              : 'Chưa làm'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{f.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 2. Bank Accounts */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Landmark className="w-4 h-4 text-blue-600" />
              2. Tài khoản ngân hàng ({compBanks.length} tài khoản)
            </div>
            {compBanks.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có tài khoản ngân hàng nào.</p>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-medium">Ngân hàng</th>
                      <th className="px-3 py-2 font-medium">Số tài khoản</th>
                      <th className="px-3 py-2 font-medium">Khách gửi</th>
                      <th className="px-3 py-2 font-medium">Đã nhập PM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {compBanks.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {b.bankName} {b.isClosed ? '(Đã đóng)' : ''}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-700">
                          {b.accountNumber || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-slate-700">
                          {b.clientSentMonths.length}/12 tháng
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums text-emerald-700 font-medium">
                          {b.enteredMonths.length}/12 tháng
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 3. Portal Credentials */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Globe className="w-4 h-4 text-blue-600" />
              3. Trang truy cập ({compPortals.length} trang)
            </div>
            {compPortals.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa lưu thông tin trang truy cập.</p>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {compPortals.map((p) => (
                  <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900">
                        {p.portalName}{' '}
                        <span className="text-slate-400 font-normal">
                          · {PORTAL_CATEGORY_LABELS[p.category]}
                        </span>
                      </div>
                      <div className="font-mono text-slate-600 mt-0.5">
                        TK: {p.username || '—'} · PIN: {p.pinCode || '—'}
                      </div>
                    </div>
                    {p.url && (
                      <a
                        href={p.url.startsWith('http') ? p.url : `https://${p.url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline shrink-0"
                      >
                        Mở trang <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Data Entry */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              4. Tiến độ nhập liệu
            </div>
            {compEntries.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có tiến độ nhập liệu.</p>
            ) : (
              <div className="space-y-2">
                {compEntries.map((e) => (
                  <div
                    key={e.id}
                    className="border border-slate-200 rounded-lg p-3.5 text-xs flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        Năm {e.year} · Phần mềm {e.softwareMode || 'Chưa rõ'}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        NV phụ trách: {e.assignedStaffName || '—'}
                        {e.generalNote ? ` · ${e.generalNote}` : ''}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-sm font-bold text-blue-700 shrink-0">
                      Tháng {e.lastCompletedMonth}/12
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Daily Tasks */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ListTodo className="w-4 h-4 text-blue-600" />
              5. Công việc hằng ngày ({compTasks.length} việc)
            </div>
            {compTasks.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có công việc phát sinh.</p>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {compTasks.map((t) => (
                  <div key={t.id} className="px-3.5 py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-slate-900">{t.title}</span>
                      <span className="font-medium text-slate-600 shrink-0">
                        {TASK_STATUS_LABELS[t.status]}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      Ngày YC: <span className="font-mono">{t.requestDate}</span> · Hạn:{' '}
                      <span className="font-mono">{t.dueDate || '—'}</span> · Người làm:{' '}
                      {t.assignedToName || 'Chưa giao'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          {/* 6. Agency Officers & Guides */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <UserCheck className="w-4 h-4 text-blue-600" />
              6. Cán bộ quản lý & Người hướng dẫn ({compContacts.length})
            </div>
            {compContacts.length === 0 ? (
              <p className="text-xs text-slate-500">
                Chưa lưu thông tin cán bộ Thuế, BHXH, HĐĐT hoặc ngân hàng.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {compContacts.map((ct) => (
                  <div
                    key={ct.id}
                    className="border border-slate-200 rounded-lg p-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[11px] font-semibold text-indigo-700">
                        {AGENCY_CONTACT_DEPT_LABELS[ct.department]}
                        {ct.roleLabel ? ` · ${ct.roleLabel}` : ''}
                      </div>
                      <div className="font-bold text-slate-900">{ct.fullName}</div>
                      {ct.phone && (
                        <div className="inline-flex items-center gap-1 font-mono text-slate-700">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {ct.phone}
                        </div>
                      )}
                      {ct.zaloName && (
                        <div className="text-slate-600">
                          Zalo: <strong className="text-slate-800">{ct.zaloName}</strong>
                        </div>
                      )}
                      {ct.note && <div className="text-slate-500">{ct.note}</div>}
                    </div>
                    {ct.zaloImageDataUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxImg(ct.zaloImageDataUrl)}
                        className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 shrink-0 hover:opacity-90"
                        title="Nhấn để phóng to ảnh Zalo"
                      >
                        <img
                          src={ct.zaloImageDataUrl}
                          alt={`Zalo ${ct.fullName}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Zalo Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <img
            src={lightboxImg}
            alt="Ảnh chụp Zalo"
            className="max-w-full max-h-[88vh] rounded-xl border border-slate-700"
          />
        </div>
      )}
    </div>
  );
};
