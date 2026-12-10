import React, { useMemo, useState } from 'react';
import { Check, Edit3, Search, UserCheck, Users, X } from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  Company,
  DataEntry,
  DataEntryMonthCell,
  ENTITY_TYPE_LABELS,
  EntityType,
  MONTHS_LIST,
} from '../types/models';
import { AgencyContactsModal } from '../components/AgencyContactsModal';
import { PageSizeOption, PaginationBar, paginateSlice } from '../components/PaginationBar';
import { StaffAssignmentFields } from '../components/StaffMultiSelect';

interface DataEntryViewProps {
  entityScope: EntityType;
  onInspectCompany: (company: Company) => void;
}

const emptyCell = (): DataEntryMonthCell => ({
  cm: 0,
  km: 0,
  mtt: 0,
  dauRa: 0,
  done: false,
  note: '',
  staffNames: [],
  responsibleName: '',
});

export const DataEntryView: React.FC<DataEntryViewProps> = ({
  entityScope,
  onInspectCompany,
}) => {
  const { companies, staff, agencyContacts, dataEntries, upsertDataEntry } = useWorkspace();
  const { canAdd, canEdit } = useAuth();

  const [year, setYear] = useState(2026);
  const [search, setSearch] = useState('');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);
  const [contactCompany, setContactCompany] = useState<Company | null>(null);

  const supportCountByCompany = useMemo(() => {
    const map = new Map<string, number>();
    agencyContacts.forEach((ct) => {
      if (ct.department === 'HO_TRO_PM' || ct.department === 'HO_TRO_HDDT') {
        map.set(ct.companyId, (map.get(ct.companyId) || 0) + 1);
      }
    });
    return map;
  }, [agencyContacts]);

  const [editingCell, setEditingCell] = useState<{
    company: Company;
    entry: DataEntry | undefined;
    month: string;
    cell: DataEntryMonthCell;
  } | null>(null);

  const [editingMeta, setEditingMeta] = useState<{
    company: Company;
    entry: DataEntry | undefined;
    softwareMode: string;
    responsibleStaffName: string;
    performerNames: string[];
    generalNote: string;
  } | null>(null);

  const entryMap = useMemo(() => {
    const map = new Map<string, DataEntry>();
    dataEntries
      .filter((e) => e.year === year)
      .forEach((e) => map.set(e.companyId, e));
    return map;
  }, [dataEntries, year]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return companies.filter((c) => {
      if (c.entityType !== entityScope || c.status === 'HET_HOP_DONG') return false;
      const e = entryMap.get(c.id);
      if (staffFilter !== 'ALL') {
        const hasStaffInMeta =
          e?.responsibleStaffName === staffFilter ||
          e?.assignedStaffName?.includes(staffFilter) ||
          (e?.performerNames || []).includes(staffFilter) ||
          c.assignedStaffName === staffFilter;
        const hasStaffInMonths = Object.values(e?.months || {}).some((cell) =>
          (cell.staffNames || []).includes(staffFilter)
        );
        if (!hasStaffInMeta && !hasStaffInMonths) return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.internalCode.toLowerCase().includes(q) ||
        c.taxCode.toLowerCase().includes(q) ||
        (e?.assignedStaffName.toLowerCase().includes(q) ?? false) ||
        (e?.responsibleStaffName?.toLowerCase().includes(q) ?? false) ||
        (e?.softwareMode.toLowerCase().includes(q) ?? false)
      );
    });
  }, [companies, entityScope, entryMap, search, staffFilter]);

  const paginatedCompanies = useMemo(
    () => paginateSlice(filteredCompanies, currentPage, pageSize),
    [filteredCompanies, currentPage, pageSize]
  );

  const computeLastCompletedMonth = (months: Record<string, DataEntryMonthCell>): number => {
    let maxMonth = 0;
    MONTHS_LIST.forEach((m, idx) => {
      if (months[m]?.done) {
        maxMonth = idx + 1;
      }
    });
    return maxMonth;
  };

  const canModify = (entry?: DataEntry) => (entry ? canEdit : canAdd);

  const handleSaveCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell) return;
    const { company, entry, month, cell } = editingCell;
    const nextMonths = { ...(entry?.months || {}), [month]: cell };
    const lastCompletedMonth = computeLastCompletedMonth(nextMonths);

    // Aggregate all performers across months + existing performers
    const aggregatedPerformers = Array.from(
      new Set([
        ...(entry?.performerNames || []),
        ...(cell.staffNames || []),
      ])
    );

    await upsertDataEntry(
      {
        companyId: company.id,
        year,
        softwareMode: entry?.softwareMode || '2023 R23',
        assignedStaffName:
          entry?.assignedStaffName ||
          entry?.responsibleStaffName ||
          company.assignedStaffName ||
          '',
        responsibleStaffName:
          entry?.responsibleStaffName || company.assignedStaffName || '',
        performerNames: aggregatedPerformers,
        lastCompletedMonth,
        months: nextMonths,
        generalNote: entry?.generalNote || '',
      },
      company.name
    );
    setEditingCell(null);
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeta) return;
    const {
      company,
      entry,
      softwareMode,
      responsibleStaffName,
      performerNames,
      generalNote,
    } = editingMeta;
    const months = entry?.months || {};
    await upsertDataEntry(
      {
        companyId: company.id,
        year,
        softwareMode,
        assignedStaffName:
          performerNames.length > 0
            ? performerNames.join(', ')
            : responsibleStaffName,
        responsibleStaffName,
        performerNames,
        lastCompletedMonth: computeLastCompletedMonth(months),
        months,
        generalNote,
      },
      company.name
    );
    setEditingMeta(null);
  };

  const activeStaff = staff.filter((s) => s.active !== false);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm font-bold border border-slate-300 rounded-lg bg-white"
          >
            {[2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                Năm dữ liệu {y}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm công ty, phần mềm, nhân viên..."
              className="pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg w-64"
            />
          </div>

          <select
            value={staffFilter}
            onChange={(e) => {
              setStaffFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Lọc theo nhân viên: Tất cả</option>
            {activeStaff.map((s) => (
              <option key={s.id} value={s.shortName}>
                {s.shortName} — {s.displayName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600">
          <span>
            <strong>V:</strong> Đầu vào (CM+KM+MTT) · <strong>R:</strong> Đầu ra
          </span>
          <span className="text-slate-500">
            Nhấn từng ô tháng để chọn nhiều nhân viên nhập & cập nhật số liệu
          </span>
        </div>
      </div>

      {/* Data Entry Progress Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {paginatedCompanies.length === 0 ? (
          <div className="p-10 text-center text-base text-slate-500">
            Chưa có {ENTITY_TYPE_LABELS[entityScope]} nào trong danh sách nhập liệu.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 font-bold text-center w-12">STT</th>
                  <th className="px-3 py-3 font-bold min-w-[230px]">
                    Công ty / Phụ trách & Thực hiện
                  </th>
                  <th className="px-3 py-3 font-bold min-w-[150px]">Tiến độ nhập liệu</th>
                  {MONTHS_LIST.map((m) => (
                    <th key={m} className="px-1.5 py-3 font-bold text-center min-w-[84px]">
                      {m}
                    </th>
                  ))}
                  <th className="px-3 py-3 font-bold min-w-[160px]">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {paginatedCompanies.map((c, idx) => {
                  const entry = entryMap.get(c.id);
                  const lastMonth = entry?.lastCompletedMonth ?? 0;
                  const pct = Math.round((lastMonth / 12) * 100);
                  const editable = canModify(entry);
                  const lead = entry?.responsibleStaffName || c.assignedStaffName || '';
                  const performers = entry?.performerNames || c.performerNames || [];

                  return (
                    <tr
                      key={c.id}
                      className={`transition-colors ${
                        idx % 2 === 0
                          ? 'bg-white hover:bg-blue-50/30'
                          : 'bg-slate-50/60 hover:bg-blue-50/40'
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center font-bold tabular-nums text-slate-600">
                        {c.orderIndex}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectCompany(c)}
                            className="font-bold text-slate-900 hover:text-blue-700 text-left"
                          >
                            {c.internalCode} · {c.name}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setContactCompany(c)}
                              title="Hỗ trợ phần mềm / HĐĐT / Cán bộ QL"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 border border-indigo-200 rounded"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              {(supportCountByCompany.get(c.id) || 0) > 0 && (
                                <span className="font-bold tabular-nums">
                                  {supportCountByCompany.get(c.id)}
                                </span>
                              )}
                            </button>
                            {editable && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingMeta({
                                    company: c,
                                    entry,
                                    softwareMode: entry?.softwareMode || '2023 R23',
                                    responsibleStaffName: lead,
                                    performerNames: performers,
                                    generalNote: entry?.generalNote || '',
                                  })
                                }
                                className="p-1 text-slate-500 hover:text-slate-900 rounded"
                                title="Sửa PM, người phụ trách & người thực hiện"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                          <div>
                            <span className="font-semibold text-slate-800">
                              {entry?.softwareMode || 'Chưa gắn PM'}
                            </span>
                            {' · '}
                            <span>
                              Phụ trách: <strong>{lead || '—'}</strong>
                            </span>
                          </div>
                          {(performers.length > 0 || entry?.assignedStaffName) && (
                            <div className="flex items-center gap-1 text-blue-800">
                              <Users className="w-3 h-3 shrink-0" />
                              <span>
                                Thực hiện:{' '}
                                {performers.length > 0
                                  ? performers.join(', ')
                                  : entry?.assignedStaffName}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Progress Bar */}
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-between text-xs tabular-nums mb-1">
                          <span className="font-bold text-slate-800">
                            {lastMonth > 0 ? `Đến T${lastMonth}/12` : 'Chưa nhập'}
                          </span>
                          <span className="text-slate-500">{pct}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 75
                                ? 'bg-emerald-600'
                                : pct >= 40
                                ? 'bg-blue-600'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>

                      {/* T1..T12 Cells showing invoice stats + multi-staff assigned per month */}
                      {MONTHS_LIST.map((m) => {
                        const cell = entry?.months?.[m];
                        const hasNumbers =
                          cell &&
                          (cell.cm > 0 || cell.km > 0 || cell.mtt > 0 || cell.dauRa > 0);
                        const totalIn = cell ? cell.cm + cell.km + cell.mtt : 0;
                        const cellStaff = cell?.staffNames || [];

                        return (
                          <td key={m} className="px-1 py-2 text-center align-top">
                            <button
                              type="button"
                              disabled={!editable}
                              onClick={() =>
                                setEditingCell({
                                  company: c,
                                  entry,
                                  month: m,
                                  cell: cell
                                    ? {
                                        ...cell,
                                        staffNames: cell.staffNames || [],
                                        responsibleName: cell.responsibleName || lead,
                                      }
                                    : { ...emptyCell(), responsibleName: lead },
                                })
                              }
                              title={
                                cell
                                  ? `${m}: Vào ${totalIn} | Ra ${cell.dauRa}` +
                                    (cellStaff.length
                                      ? ` | NV nhập: ${cellStaff.join(', ')}`
                                      : '') +
                                    (cell.note ? ` — ${cell.note}` : '')
                                  : `Nhấn để chọn NV & nhập số liệu ${m}`
                              }
                              className={`w-full px-1.5 py-1.5 rounded-md border text-xs tabular-nums transition-colors ${
                                cell?.done
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950 hover:bg-emerald-100'
                                  : hasNumbers || cellStaff.length > 0
                                  ? 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                                  : 'bg-white border-slate-200 text-slate-400 hover:border-slate-400'
                              } ${!editable ? 'cursor-default' : 'cursor-pointer'}`}
                            >
                              {cell || cellStaff.length > 0 ? (
                                <div className="space-y-0.5 leading-tight">
                                  <div className="flex items-center justify-center gap-0.5 font-bold">
                                    {cell?.done && (
                                      <Check className="w-3 h-3 text-emerald-700 shrink-0" />
                                    )}
                                    <span>V:{totalIn}</span>
                                    <span className="opacity-70">/R:{cell?.dauRa || 0}</span>
                                  </div>
                                  {cellStaff.length > 0 && (
                                    <div className="text-[11px] font-bold text-blue-800 truncate">
                                      {cellStaff.join(', ')}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span>—</span>
                              )}
                            </button>
                          </td>
                        );
                      })}

                      <td className="px-3 py-2.5 text-slate-700">
                        {entry?.generalNote || '—'}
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

      {/* Edit Month Invoice Numbers & Multi-Staff Performers Modal */}
      {editingCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setEditingCell(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Nhập liệu tháng {editingCell.month}/{year}
                </h3>
                <p className="text-sm text-slate-600">
                  {editingCell.company.internalCode} — {editingCell.company.name}
                </p>
              </div>
              <button type="button" onClick={() => setEditingCell(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveCell} className="space-y-4 text-sm">
              {/* Per-month multi-staff selection (Req #11) */}
              <StaffAssignmentFields
                staff={staff}
                responsibleName={editingCell.cell.responsibleName || ''}
                performerNames={editingCell.cell.staffNames || []}
                responsibleLabel={`Người phụ trách tháng ${editingCell.month}`}
                performerLabel={`Nhân viên trực tiếp nhập tháng ${editingCell.month} (chọn nhiều người)`}
                onChangeResponsible={(name) =>
                  setEditingCell({
                    ...editingCell,
                    cell: { ...editingCell.cell, responsibleName: name },
                  })
                }
                onChangePerformers={(names) =>
                  setEditingCell({
                    ...editingCell,
                    cell: { ...editingCell.cell, staffNames: names },
                  })
                }
                compact
              />

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    HĐ Có mã (CM)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingCell.cell.cm}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        cell: { ...editingCell.cell, cm: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    HĐ Không mã (KM)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingCell.cell.km}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        cell: { ...editingCell.cell, km: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Máy tính tiền (MTT)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingCell.cell.mtt}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        cell: { ...editingCell.cell, mtt: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Hóa đơn Đầu ra
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editingCell.cell.dauRa}
                    onChange={(e) =>
                      setEditingCell({
                        ...editingCell,
                        cell: { ...editingCell.cell, dauRa: Number(e.target.value) || 0 },
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm font-bold text-emerald-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingCell.cell.done}
                  onChange={(e) =>
                    setEditingCell({
                      ...editingCell,
                      cell: { ...editingCell.cell, done: e.target.checked },
                    })
                  }
                  className="rounded border-slate-300 w-4 h-4"
                />
                Đánh dấu đã nhập liệu hoàn tất tháng {editingCell.month}
              </label>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Ghi chú hóa đơn tháng {editingCell.month}
                </label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="VD: 1 HĐ bị thay thế, chuyển ASP..."
                  value={editingCell.cell.note}
                  onChange={(e) =>
                    setEditingCell({
                      ...editingCell,
                      cell: { ...editingCell.cell, note: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Lưu tháng {editingCell.month}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Software & Staff Meta Modal */}
      {editingMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setEditingMeta(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Thông tin nhập liệu — {editingMeta.company.internalCode}
              </h3>
              <button type="button" onClick={() => setEditingMeta(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveMeta} className="space-y-4 text-sm">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Phiên bản phần mềm (ASP, 2023 R23, Fast...)
                </label>
                <input
                  type="text"
                  maxLength={64}
                  value={editingMeta.softwareMode}
                  onChange={(e) => setEditingMeta({ ...editingMeta, softwareMode: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <StaffAssignmentFields
                staff={staff}
                responsibleName={editingMeta.responsibleStaffName}
                performerNames={editingMeta.performerNames}
                onChangeResponsible={(name) =>
                  setEditingMeta({ ...editingMeta, responsibleStaffName: name })
                }
                onChangePerformers={(names) =>
                  setEditingMeta({ ...editingMeta, performerNames: names })
                }
              />

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Ghi chú chung
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editingMeta.generalNote}
                  onChange={(e) => setEditingMeta({ ...editingMeta, generalNote: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingMeta(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Agency / Software Support Contacts Modal */}
      <AgencyContactsModal
        company={contactCompany}
        defaultDepartment="HO_TRO_PM"
        onClose={() => setContactCompany(null)}
      />
    </div>
  );
};
