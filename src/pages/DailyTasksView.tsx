import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Image as ImageIcon,
  Lock,
  Paperclip,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CreateTaskInput, useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  Company,
  DailyTask,
  ENTITY_TYPE_LABELS,
  EntityType,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  TaskAttachment,
  TaskPriority,
  TaskStatus,
} from '../types/models';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { PaginationBar, PageSizeOption, paginateSlice } from '../components/PaginationBar';

interface DailyTasksViewProps {
  entityScope: EntityType;
  onInspectCompany: (company: Company) => void;
  openCreateSignal?: number;
}

type TaskTab = 'MY_TASKS' | 'ALL_TASKS' | 'ASSIGNED_BY_ME' | 'OVERDUE';

export const DailyTasksView: React.FC<DailyTasksViewProps> = ({
  entityScope,
  onInspectCompany,
  openCreateSignal = 0,
}) => {
  const {
    companies,
    staff,
    dailyTasks,
    createDailyTask,
    updateDailyTask,
    deleteDailyTask,
    fetchTaskAttachments,
    addTaskAttachment,
    deleteTaskAttachment,
    showToast,
  } = useWorkspace();
  const { currentAccount, isAdmin, canAdd, canEdit, canDelete } = useAuth();

  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);

  const [tab, setTab] = useState<TaskTab>('MY_TASKS');
  const [search, setSearch] = useState('');
  const [dateScope, setDateScope] = useState<'ALL' | 'DAY' | 'MONTH' | 'YEAR'>('ALL');
  const [dateValue, setDateValue] = useState(today);
  const [monthValue, setMonthValue] = useState(currentMonth);
  const [yearValue, setYearValue] = useState(currentYear);
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus | 'QUA_HAN'>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<{
    requestDate: string;
    dueDate: string;
    companyId: string;
    title: string;
    description: string;
    priority: TaskPriority;
    assignedToStaffId: string;
    performerNames: string[];
    attentionNote: string;
    attachments: { fileName: string; mimeType: string; dataUrl: string }[];
  }>({
    requestDate: today,
    dueDate: today,
    companyId: '',
    title: '',
    description: '',
    priority: 'TRUNG_BINH',
    assignedToStaffId: '',
    performerNames: [],
    attentionNote: '',
    attachments: [],
  });

  // Detail Drawer
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const selectedTask = useMemo(
    () => dailyTasks.find((t) => t.id === selectedTaskId) || null,
    [dailyTasks, selectedTaskId]
  );
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [loadingAtts, setLoadingAtts] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [noteForm, setNoteForm] = useState({
    status: 'GIAO_VIEC' as TaskStatus,
    performerNames: [] as string[],
    assigneeNote: '',
    attentionNote: '',
  });
  const [savingDetail, setSavingDetail] = useState(false);

  useEffect(() => {
    if (openCreateSignal > 0 && canAdd) {
      openCreateModal();
    }
  }, [openCreateSignal]);

  useEffect(() => {
    if (!selectedTask) {
      setAttachments([]);
      return;
    }
    setNoteForm({
      status: selectedTask.status,
      performerNames: selectedTask.performerNames || [],
      assigneeNote: selectedTask.assigneeNote || '',
      attentionNote: selectedTask.attentionNote || '',
    });
    let active = true;
    setLoadingAtts(true);
    fetchTaskAttachments(selectedTask.id)
      .then((list) => {
        if (active) setAttachments(list);
      })
      .finally(() => {
        if (active) setLoadingAtts(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTask?.id, selectedTask?.attachmentCount]);

  useEffect(() => {
    setCompanyFilter('ALL');
    setPage(1);
  }, [entityScope]);

  useEffect(() => {
    setPage(1);
  }, [tab, search, dateScope, dateValue, monthValue, yearValue, companyFilter, assigneeFilter, statusFilter]);

  const scopedCompanies = useMemo(
    () => companies.filter((c) => c.entityType === entityScope),
    [companies, entityScope]
  );

  const scopedCompanyIds = useMemo(
    () => new Set(scopedCompanies.map((c) => c.id)),
    [scopedCompanies]
  );

  const scopedTasks = useMemo(
    () => dailyTasks.filter((t) => scopedCompanyIds.has(t.companyId)),
    [dailyTasks, scopedCompanyIds]
  );

  const compMap = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);

  const isAssignedToMe = (t: DailyTask) =>
    t.assignedToUid === currentAccount?.id ||
    (Boolean(currentAccount?.shortName) &&
      (t.assignedToName.includes(currentAccount?.shortName || '') ||
        (t.performerNames || []).includes(currentAccount?.shortName || '')));

  const isOverdue = (t: DailyTask) =>
    t.status !== 'DA_HOAN_THANH' && Boolean(t.dueDate) && t.dueDate < today;

  const counts = useMemo(() => {
    return {
      my: scopedTasks.filter((t) => isAssignedToMe(t) && t.status !== 'DA_HOAN_THANH').length,
      all: scopedTasks.length,
      byMe: scopedTasks.filter((t) => t.assignedByUid === currentAccount?.id).length,
      overdue: scopedTasks.filter(isOverdue).length,
    };
  }, [scopedTasks, currentAccount, today]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (tab === 'MY_TASKS' && !isAssignedToMe(t)) return false;
      if (tab === 'ASSIGNED_BY_ME' && t.assignedByUid !== currentAccount?.id) return false;
      if (tab === 'OVERDUE' && !isOverdue(t)) return false;

      if (dateScope === 'DAY' && t.requestDate !== dateValue) return false;
      if (dateScope === 'MONTH' && !t.requestDate.startsWith(monthValue)) return false;
      if (dateScope === 'YEAR' && !t.requestDate.startsWith(yearValue)) return false;

      if (companyFilter !== 'ALL' && t.companyId !== companyFilter) return false;
      if (assigneeFilter !== 'ALL') {
        const targetStaff = staff.find((s) => s.id === assigneeFilter);
        const matchLead = t.assignedToStaffId === assigneeFilter;
        const matchPerf = targetStaff ? (t.performerNames || []).includes(targetStaff.shortName) : false;
        if (!matchLead && !matchPerf) return false;
      }

      if (statusFilter === 'QUA_HAN') {
        if (!isOverdue(t)) return false;
      } else if (statusFilter !== 'ALL' && t.status !== statusFilter) {
        return false;
      }

      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.companyName.toLowerCase().includes(q) ||
        t.assignedToName.toLowerCase().includes(q) ||
        (t.performerNames || []).join(' ').toLowerCase().includes(q) ||
        t.assigneeNote.toLowerCase().includes(q) ||
        t.attentionNote.toLowerCase().includes(q)
      );
    });
  }, [
    scopedTasks,
    tab,
    dateScope,
    dateValue,
    monthValue,
    yearValue,
    companyFilter,
    assigneeFilter,
    statusFilter,
    search,
    currentAccount,
    today,
    staff,
  ]);

  const pagedTasks = useMemo(
    () => paginateSlice(filteredTasks, page, pageSize),
    [filteredTasks, page, pageSize]
  );

  const openCreateModal = () => {
    const myStaff = staff.find(
      (s) => s.linkedUid === currentAccount?.id || s.shortName === currentAccount?.shortName
    );
    setDraft({
      requestDate: today,
      dueDate: today,
      companyId: scopedCompanies[0]?.id || '',
      title: '',
      description: '',
      priority: 'TRUNG_BINH',
      assignedToStaffId: myStaff?.id || staff[0]?.id || '',
      performerNames: [],
      attentionNote: '',
      attachments: [],
    });
    setCreateOpen(true);
  };

  const handleImageFiles = async (files: FileList | File[], target: 'CREATE' | 'DETAIL') => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (arr.length === 0) return;

    for (const file of arr.slice(0, 5)) {
      try {
        const compressed = await compressImageToDataUrl(file);
        const item = {
          fileName: file.name || `anh_chup_${Date.now()}.jpg`,
          mimeType: compressed.mimeType,
          dataUrl: compressed.dataUrl,
        };
        if (target === 'CREATE') {
          setDraft((prev) => ({
            ...prev,
            attachments: [...prev.attachments, item].slice(0, 6),
          }));
        } else if (selectedTask) {
          await addTaskAttachment(selectedTask, item);
          const refreshed = await fetchTaskAttachments(selectedTask.id);
          setAttachments(refreshed);
        }
      } catch {
        showToast('Không thể nén ảnh chụp này, vui lòng thử ảnh khác.');
      }
    }
  };

  const handlePasteEvent = async (
    e: React.ClipboardEvent,
    target: 'CREATE' | 'DETAIL'
  ) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      await handleImageFiles(files, target);
      showToast(`Đã dán ${files.length} ảnh chụp từ bộ nhớ tạm`);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.companyId || !draft.title.trim()) return;
    setCreating(true);
    try {
      const comp = compMap.get(draft.companyId);
      const member = staff.find((s) => s.id === draft.assignedToStaffId);
      const payload: CreateTaskInput = {
        requestDate: draft.requestDate,
        dueDate: draft.dueDate,
        companyId: draft.companyId,
        companyName: comp?.name || 'Đơn vị',
        title: draft.title,
        description: draft.description,
        priority: draft.priority,
        assignedToStaffId: member?.id || '',
        assignedToUid: member?.linkedUid || '',
        assignedToName: member?.displayName || member?.shortName || 'Chưa phân công',
        performerNames: draft.performerNames,
        attentionNote: draft.attentionNote,
        attachments: draft.attachments,
      };
      await createDailyTask(payload);
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const canUpdateSelectedTask = (t: DailyTask) => {
    if (isAdmin) return true;
    if (t.status === 'DA_HOAN_THANH') return false;
    if (canEdit) return true;
    return canAdd && isAssignedToMe(t);
  };

  const handleSaveDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !canUpdateSelectedTask(selectedTask)) return;
    setSavingDetail(true);
    try {
      await updateDailyTask(selectedTask, {
        status: noteForm.status,
        performerNames: noteForm.performerNames,
        assigneeNote: noteForm.assigneeNote,
        attentionNote: noteForm.attentionNote,
        completedAt:
          noteForm.status === 'DA_HOAN_THANH'
            ? selectedTask.completedAt || new Date().toISOString().slice(0, 19)
            : '',
      });
    } finally {
      setSavingDetail(false);
    }
  };

  const statusTextClass = (t: DailyTask) => {
    if (isOverdue(t)) return 'text-red-600 font-semibold';
    if (t.status === 'DA_HOAN_THANH') return 'text-emerald-700 font-semibold';
    if (t.status === 'CHO_KET_QUA') return 'text-amber-700 font-semibold';
    if (t.status === 'DA_NHAN') return 'text-blue-700 font-semibold';
    return 'text-slate-700 font-medium';
  };

  return (
    <div className="space-y-4">
      {/* Main Tabs: Việc của tôi (Default) | Toàn bộ công việc | Việc tôi giao | Quá hạn */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-0.5 bg-slate-100 border border-slate-200 rounded-lg">
            {(
              [
                { id: 'MY_TASKS', label: `Việc của tôi (${counts.my})` },
                { id: 'ALL_TASKS', label: `Toàn bộ công việc (${counts.all})` },
                { id: 'ASSIGNED_BY_ME', label: `Việc tôi giao (${counts.byMe})` },
                { id: 'OVERDUE', label: `Quá hạn (${counts.overdue})` },
              ] as { id: TaskTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? item.id === 'OVERDUE'
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'bg-white text-slate-900 shadow-xs'
                    : item.id === 'OVERDUE' && counts.overdue > 0
                    ? 'text-red-600 hover:text-red-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {canAdd && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Giao việc mới
            </button>
          )}
        </div>

        {/* Filter Row: Day / Month / Year + Company + Assignee + Status */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên công việc, công ty, ghi chú..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={dateScope}
              onChange={(e) => setDateScope(e.target.value as typeof dateScope)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">Mọi thời gian</option>
              <option value="DAY">Theo Ngày</option>
              <option value="MONTH">Theo Tháng</option>
              <option value="YEAR">Theo Năm</option>
            </select>
            {dateScope === 'DAY' && (
              <input
                type="date"
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              />
            )}
            {dateScope === 'MONTH' && (
              <input
                type="month"
                value={monthValue}
                onChange={(e) => setMonthValue(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              />
            )}
            {dateScope === 'YEAR' && (
              <select
                value={yearValue}
                onChange={(e) => setYearValue(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              >
                {['2024', '2025', '2026', '2027'].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
          </div>

          <select
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white max-w-[180px]"
          >
            <option value="ALL">{ENTITY_TYPE_LABELS[entityScope]}: Tất cả</option>
            {scopedCompanies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.internalCode} — {c.name}
              </option>
            ))}
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Người nhận: Tất cả</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortName} ({s.displayName})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Trạng thái: Tất cả</option>
            <option value="GIAO_VIEC">Giao việc</option>
            <option value="DA_NHAN">Đã nhận</option>
            <option value="CHO_KET_QUA">Chờ kết quả</option>
            <option value="DA_HOAN_THANH">Đã hoàn thành</option>
            <option value="QUA_HAN">Chưa hoàn thành quá hạn</option>
          </select>
        </div>
      </div>

      {/* Tasks Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              {tab === 'MY_TASKS'
                ? 'Bạn chưa có công việc nào được phân công trong bộ lọc hiện tại.'
                : 'Không có công việc nào phù hợp bộ lọc.'}
            </p>
            <p className="text-xs text-slate-500">
              Bạn có thể chuyển sang tab "Toàn bộ công việc" hoặc bấm "Giao việc mới" để tạo yêu cầu xử lý.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 font-bold w-32">Ngày YC / Hạn</th>
                  <th className="px-3 py-3 font-bold min-w-[180px]">Đơn vị yêu cầu</th>
                  <th className="px-3 py-3 font-bold min-w-[260px]">Công việc cần xử lý</th>
                  <th className="px-3 py-3 font-bold w-44">Phụ trách & Thực hiện</th>
                  <th className="px-3 py-3 font-bold w-36">Trạng thái</th>
                  <th className="px-3 py-3 font-bold min-w-[190px]">Ghi chú & Chú ý</th>
                  <th className="px-3 py-3 font-bold text-right w-16">Ảnh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedTasks.map((t, idx) => {
                  const overdue = isOverdue(t);
                  const comp = compMap.get(t.companyId);

                  return (
                    <tr
                      key={t.id}
                      onClick={() => setSelectedTaskId(t.id)}
                      className={`cursor-pointer transition-colors ${
                        overdue
                          ? 'bg-red-50/50 hover:bg-red-50/80'
                          : t.status === 'DA_HOAN_THANH'
                          ? 'bg-emerald-50/35 hover:bg-emerald-50/60'
                          : idx % 2 === 1
                          ? 'bg-slate-50/60 hover:bg-slate-100/70'
                          : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                        <div className="text-slate-800">{t.requestDate}</div>
                        <div
                          className={`text-xs ${
                            overdue ? 'text-red-600 font-bold' : 'text-slate-500'
                          }`}
                        >
                          Hạn: {t.dueDate || '—'}
                        </div>
                      </td>

                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (comp) onInspectCompany(comp);
                          }}
                          className="text-left font-bold text-slate-900 hover:text-blue-700"
                        >
                          {t.companyName}
                        </button>
                        <div className="text-xs text-slate-500">
                          Giao bởi: {t.assignedByName}
                        </div>
                      </td>

                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">{t.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                          Ưu tiên: {TASK_PRIORITY_LABELS[t.priority]}
                          {t.description ? ` · ${t.description}` : ''}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-slate-800">
                        <div className="font-semibold">
                          {t.assignedToName || 'Chưa giao'}
                        </div>
                        {t.performerNames && t.performerNames.length > 0 && (
                          <div className="text-xs text-blue-700 mt-0.5">
                            Thực hiện: {t.performerNames.join(', ')}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className={statusTextClass(t)}>
                          {overdue
                            ? `Quá hạn (${TASK_STATUS_LABELS[t.status]})`
                            : TASK_STATUS_LABELS[t.status]}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 space-y-0.5">
                        {t.assigneeNote && (
                          <div className="text-slate-700 line-clamp-1">
                            <span className="font-semibold">Ghi chú:</span> {t.assigneeNote}
                          </div>
                        )}
                        {t.attentionNote && (
                          <div className="text-amber-700 line-clamp-1">
                            <span className="font-semibold">Chú ý:</span> {t.attentionNote}
                          </div>
                        )}
                        {!t.assigneeNote && !t.attentionNote && (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                        {t.attachmentCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                            <Paperclip className="w-3.5 h-3.5" />
                            {t.attachmentCount}
                          </span>
                        ) : (
                          <span className="text-slate-300">0</span>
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
          totalItems={filteredTasks.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="công việc"
        />
      </div>

      {/* Create Task Modal (with Ctrl+V Screenshot Paste) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setCreateOpen(false)}
            aria-hidden="true"
          />
          <div
            onPaste={(e) => handlePasteEvent(e, 'CREATE')}
            className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Giao công việc mới</h3>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="overflow-y-auto p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {ENTITY_TYPE_LABELS[entityScope]} yêu cầu *
                  </label>
                  <select
                    required
                    value={draft.companyId}
                    onChange={(e) => setDraft({ ...draft, companyId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="">-- Chọn từ danh sách {ENTITY_TYPE_LABELS[entityScope]} --</option>
                    {scopedCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.internalCode} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Người phụ trách chính *
                  </label>
                  <select
                    required
                    value={draft.assignedToStaffId}
                    onChange={(e) => setDraft({ ...draft, assignedToStaffId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="">-- Chọn nhân viên phụ trách --</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shortName} — {s.displayName} ({s.title || s.department})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Người cùng thực hiện (có thể chọn nhiều nhân viên)
                </label>
                <div className="flex flex-wrap gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/70">
                  {staff.filter((s) => s.active !== false).map((s) => {
                    const checked = draft.performerNames.includes(s.shortName);
                    return (
                      <label
                        key={s.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-sm cursor-pointer transition-colors ${
                          checked
                            ? 'bg-blue-700 text-white border-blue-800 font-semibold'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setDraft((prev) => ({
                              ...prev,
                              performerNames: checked
                                ? prev.performerNames.filter((n) => n !== s.shortName)
                                : [...prev.performerNames, s.shortName],
                            }))
                          }
                          className="sr-only"
                        />
                        <span>{s.shortName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Công việc cần xử lý *
                </label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  placeholder="VD: Làm hồ sơ vay MB, Báo tăng BHXH, Xuất sổ quỹ..."
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngày yêu cầu
                  </label>
                  <input
                    type="date"
                    required
                    value={draft.requestDate}
                    onChange={(e) => setDraft({ ...draft, requestDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hạn hoàn thành
                  </label>
                  <input
                    type="date"
                    value={draft.dueDate}
                    onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mức ưu tiên
                  </label>
                  <select
                    value={draft.priority}
                    onChange={(e) =>
                      setDraft({ ...draft, priority: e.target.value as TaskPriority })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  >
                    <option value="THAP">Thấp</option>
                    <option value="TRUNG_BINH">Trung bình</option>
                    <option value="CAO">Cao</option>
                    <option value="KHAN_CAP">Khẩn cấp</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mô tả chi tiết yêu cầu
                </label>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nội dung cần chú ý (hiển thị nổi bật cho người nhận việc)
                </label>
                <input
                  type="text"
                  maxLength={1500}
                  placeholder="VD: Xem email khách hàng, hỏi lại số dư đầu kỳ..."
                  value={draft.attentionNote}
                  onChange={(e) => setDraft({ ...draft, attentionNote: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              {/* Screenshot Paste & Upload Dropzone */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Đính kèm ảnh chụp từ Zalo / Messenger / Màn hình
                </label>
                <div className="border border-dashed border-slate-300 rounded-lg p-4 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-slate-600">
                    <ClipboardPaste className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      Nhấn <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[11px]">Ctrl+V</kbd> trực tiếp để dán ảnh chụp màn hình hoặc chọn tệp ảnh từ máy.
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    Chọn ảnh
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) handleImageFiles(e.target.files, 'CREATE');
                      }}
                    />
                  </label>
                </div>

                {draft.attachments.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                    {draft.attachments.map((att, idx) => (
                      <div
                        key={idx}
                        className="relative group border border-slate-200 rounded-lg overflow-hidden bg-slate-100 aspect-video"
                      >
                        <img
                          src={att.dataUrl}
                          alt={att.fileName}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              attachments: prev.attachments.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 p-1 bg-slate-900/75 text-white rounded-full hover:bg-red-600"
                          aria-label="Xóa ảnh"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                >
                  {creating ? 'Đang tạo...' : 'Giao việc ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Detail Slide-over Drawer */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setSelectedTaskId(null)}
            aria-hidden="true"
          />
          <div
            onPaste={(e) => {
              if (canUpdateSelectedTask(selectedTask)) {
                handlePasteEvent(e, 'DETAIL');
              }
            }}
            className="relative z-10 w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-blue-700">{selectedTask.companyName}</span>
                  <span>·</span>
                  <span className="font-mono">YC: {selectedTask.requestDate}</span>
                  <span>·</span>
                  <span className={`font-mono ${isOverdue(selectedTask) ? 'text-red-600 font-semibold' : ''}`}>
                    Hạn: {selectedTask.dueDate || 'Chưa đặt'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">{selectedTask.title}</h3>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {canDelete && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteDailyTask(selectedTask);
                      setSelectedTaskId(null);
                    }}
                    title="Xóa công việc"
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(null)}
                  className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm">
              {/* Metadata summary */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs">
                <div>
                  <div className="text-slate-500">Người giao việc</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {selectedTask.assignedByName}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Người phụ trách</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {selectedTask.assignedToName || 'Chưa giao'}
                  </div>
                  {selectedTask.performerNames && selectedTask.performerNames.length > 0 && (
                    <div className="text-xs text-blue-700 mt-0.5">
                      Cùng thực hiện: {selectedTask.performerNames.join(', ')}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-slate-500">Ưu tiên</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {TASK_PRIORITY_LABELS[selectedTask.priority]}
                  </div>
                </div>
              </div>

              {selectedTask.description && (
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-700">Chi tiết yêu cầu</div>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap bg-slate-50/70 border border-slate-200 rounded-lg p-3">
                    {selectedTask.description}
                  </p>
                </div>
              )}

              {/* Locked Notice if Completed & Non-Admin */}
              {selectedTask.status === 'DA_HOAN_THANH' && !isAdmin && (
                <div className="flex items-center gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Công việc đã hoàn thành và được khóa trạng thái. Chỉ Quản trị viên mới có quyền mở lại hoặc điều chỉnh.
                  </span>
                </div>
              )}

              {/* Assignee Status & Notes Form */}
              <form onSubmit={handleSaveDetail} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Người cùng thực hiện
                  </label>
                  <div className="flex flex-wrap gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/70">
                    {staff.filter((s) => s.active !== false).map((s) => {
                      const checked = noteForm.performerNames.includes(s.shortName);
                      const disabled = !canUpdateSelectedTask(selectedTask);
                      return (
                        <label
                          key={s.id}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-sm cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-700 text-white border-blue-800 font-semibold'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                        >
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={checked}
                            onChange={() =>
                              setNoteForm((prev) => ({
                                ...prev,
                                performerNames: checked
                                  ? prev.performerNames.filter((n) => n !== s.shortName)
                                  : [...prev.performerNames, s.shortName],
                              }))
                            }
                            className="sr-only"
                          />
                          <span>{s.shortName}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Trạng thái xử lý
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      ['GIAO_VIEC', 'DA_NHAN', 'CHO_KET_QUA', 'DA_HOAN_THANH'] as TaskStatus[]
                    ).map((st) => {
                      const active = noteForm.status === st;
                      const disabled = !canUpdateSelectedTask(selectedTask);
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={disabled}
                          onClick={() => setNoteForm({ ...noteForm, status: st })}
                          className={`px-3 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                            active
                              ? st === 'DA_HOAN_THANH'
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : 'bg-blue-700 text-white border-blue-800'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                        >
                          {TASK_STATUS_LABELS[st]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nội dung ghi chú của người nhận việc
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    disabled={!canUpdateSelectedTask(selectedTask)}
                    placeholder="Nhập tiến độ xử lý, kết quả phản hồi từ khách hàng / cơ quan thuế..."
                    value={noteForm.assigneeNote}
                    onChange={(e) => setNoteForm({ ...noteForm, assigneeNote: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-amber-800 mb-1 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    Nội dung cần chú ý
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    disabled={!canUpdateSelectedTask(selectedTask)}
                    placeholder="Các điểm rủi ro, lưu ý đặc biệt cần bàn giao hoặc kiểm tra lại..."
                    value={noteForm.attentionNote}
                    onChange={(e) => setNoteForm({ ...noteForm, attentionNote: e.target.value })}
                    className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-lg text-xs disabled:opacity-70"
                  />
                </div>

                {canUpdateSelectedTask(selectedTask) && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingDetail}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {savingDetail ? 'Đang lưu...' : 'Lưu cập nhật công việc'}
                    </button>
                  </div>
                )}
              </form>

              {/* Screenshot Attachments Section */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <ImageIcon className="w-4 h-4 text-blue-600" />
                    Ảnh chụp đính kèm ({attachments.length})
                  </div>
                  {canUpdateSelectedTask(selectedTask) && (
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer">
                      <Upload className="w-3 h-3" />
                      Thêm ảnh (hoặc Ctrl+V)
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files) handleImageFiles(e.target.files, 'DETAIL');
                        }}
                      />
                    </label>
                  )}
                </div>

                {loadingAtts ? (
                  <p className="text-xs text-slate-400">Đang tải ảnh đính kèm...</p>
                ) : attachments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Chưa có ảnh chụp nào được đính kèm cho công việc này.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 group relative"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(att.dataUrl)}
                          className="block w-full aspect-video overflow-hidden"
                        >
                          <img
                            src={att.dataUrl}
                            alt={att.fileName}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </button>
                        <div className="px-2 py-1.5 text-[11px] text-slate-600 flex items-center justify-between gap-1">
                          <span className="truncate">{att.fileName}</span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTaskAttachment(selectedTask, att.id);
                                setAttachments((prev) => prev.filter((a) => a.id !== att.id));
                              }}
                              className="text-slate-400 hover:text-red-600 shrink-0"
                              title="Xóa ảnh"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-6"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 text-white bg-white/15 hover:bg-white/25 rounded-full"
            aria-label="Đóng ảnh"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Ảnh chụp công việc"
            className="max-w-full max-h-full rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
