import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Edit3,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace, CreateTaxTypeInput } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  Company,
  CompanyTaxTypeConfig,
  ENTITY_TYPE_LABELS,
  EntityType,
  MONTHS_LIST,
  PeriodType,
  QUARTERS_LIST,
  TaxDeadlineConfig,
  TaxFiling,
  TaxType,
} from '../types/models';
import { AgencyContactsModal } from '../components/AgencyContactsModal';
import { PageSizeOption, PaginationBar, paginateSlice } from '../components/PaginationBar';
import { StaffAssignmentFields } from '../components/StaffMultiSelect';
import {
  buildDefaultDeadlinesForYear,
  calcDaysRemaining,
  formatVnDate,
  getDefaultDueDate,
} from '../data/vietnamBanks';

interface TaxFilingViewProps {
  entityScope: EntityType;
  onInspectCompany: (company: Company) => void;
}

const PERIOD_TAB_LABELS: Record<PeriodType, string> = {
  THANG: 'Kê khai Tháng',
  QUY: 'Kê khai Quý',
  NAM: 'Kê khai Năm',
};

const TAX_COLOR_PALETTE = [
  { bg: 'bg-blue-50', text: 'text-blue-900', border: 'border-blue-200', dot: '#1d4ed8' },
  { bg: 'bg-emerald-50', text: 'text-emerald-900', border: 'border-emerald-200', dot: '#047857' },
  { bg: 'bg-amber-50', text: 'text-amber-900', border: 'border-amber-200', dot: '#b45309' },
  { bg: 'bg-purple-50', text: 'text-purple-900', border: 'border-purple-200', dot: '#6d28d9' },
  { bg: 'bg-rose-50', text: 'text-rose-900', border: 'border-rose-200', dot: '#be123c' },
  { bg: 'bg-cyan-50', text: 'text-cyan-900', border: 'border-cyan-200', dot: '#0e7490' },
];

export const TaxFilingView: React.FC<TaxFilingViewProps> = ({
  entityScope,
  onInspectCompany,
}) => {
  const {
    companies,
    staff,
    agencyContacts,
    taxTypes,
    taxFilings,
    taxDeadlines,
    updateCompany,
    upsertTaxFiling,
    createTaxType,
    updateTaxType,
    deleteTaxType,
    saveTaxDeadlines,
  } = useWorkspace();
  const { canAdd, canEdit, canDelete } = useAuth();

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear() >= 2024 ? now.getFullYear() : 2026);
  const [periodType, setPeriodType] = useState<PeriodType>('THANG');
  const [periodKey, setPeriodKey] = useState<string>(`T${now.getMonth() + 1}`);
  const [selectedTaxTypeId, setSelectedTaxTypeId] = useState<string>('ALL');
  const [onlyUrgentAlert, setOnlyUrgentAlert] = useState(false);
  const [showUrgentDrawer, setShowUrgentDrawer] = useState(false);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);

  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [contactCompany, setContactCompany] = useState<Company | null>(null);

  // Per-company flexible tax configuration modal
  const [companyTaxModal, setCompanyTaxModal] = useState<Company | null>(null);
  const [companyTaxDraft, setCompanyTaxDraft] = useState<Record<string, CompanyTaxTypeConfig>>({});

  // Per-filing staff assignment modal
  const [staffModalTarget, setStaffModalTarget] = useState<{
    company: Company;
    taxType: TaxType;
    filing?: TaxFiling;
    responsible: string;
    performers: string[];
  } | null>(null);

  // Deadline manual adjustment modal
  const [deadlineModalOpen, setDeadlineModalOpen] = useState(false);
  const [deadlineDrafts, setDeadlineDrafts] = useState<TaxDeadlineConfig[]>([]);

  // Tax Types Config Modal
  const [configOpen, setConfigOpen] = useState(false);
  const [editingType, setEditingType] = useState<TaxType | null>(null);
  const [typeForm, setTypeForm] = useState<CreateTaxTypeInput>({
    code: '',
    name: '',
    defaultPeriodType: 'THANG',
    applyToAll: false,
    companyIds: [],
    active: true,
  });

  const taxOfficerCountByCompany = useMemo(() => {
    const map = new Map<string, number>();
    agencyContacts.forEach((ct) => {
      if (ct.department === 'CAN_BO_THUE') {
        map.set(ct.companyId, (map.get(ct.companyId) || 0) + 1);
      }
    });
    return map;
  }, [agencyContacts]);

  const handlePeriodTypeChange = (next: PeriodType) => {
    setPeriodType(next);
    setCurrentPage(1);
    if (next === 'THANG') setPeriodKey(`T${Math.min(12, Math.max(1, now.getMonth() + 1))}`);
    else if (next === 'QUY') setPeriodKey(`Q${Math.floor(now.getMonth() / 3) + 1}`);
    else setPeriodKey('NAM');
  };

  // Resolve deadline map for current year
  const deadlineMap = useMemo(() => {
    const map = new Map<string, TaxDeadlineConfig>();
    const defaults = buildDefaultDeadlinesForYear(year);
    defaults.forEach((d) => map.set(`${d.periodType}_${d.periodKey}`, d));
    taxDeadlines
      .filter((d) => d.year === year)
      .forEach((d) => map.set(`${d.periodType}_${d.periodKey}`, d));
    return map;
  }, [taxDeadlines, year]);

  const currentDeadline = deadlineMap.get(`${periodType}_${periodKey}`);
  const currentDueDate = currentDeadline?.dueDate || getDefaultDueDate(year, periodType, periodKey);
  const currentDaysRemaining = calcDaysRemaining(currentDueDate);

  const scopedCompanies = useMemo(
    () =>
      companies.filter(
        (c) =>
          c.entityType === entityScope &&
          c.status !== 'HET_HOP_DONG' &&
          c.status !== 'NGUNG_HOAT_DONG'
      ),
    [companies, entityScope]
  );

  const scopedCompanyIds = useMemo(
    () => new Set(scopedCompanies.map((c) => c.id)),
    [scopedCompanies]
  );

  // Determine which TaxTypes apply to a specific company for a given periodType
  const getTaxTypesForCompany = (company: Company, targetPeriodType: PeriodType): TaxType[] => {
    return taxTypes.filter((tt) => {
      if (!tt.active) return false;
      const customCfg = company.taxTypeConfigs?.[tt.id];
      if (customCfg) {
        return customCfg.enabled && customCfg.periodType === targetPeriodType;
      }
      const applies = tt.applyToAll || tt.companyIds.includes(company.id);
      if (!applies) return false;
      // Flexible default: GTGT respects company's filingFrequency unless overridden
      const effectivePeriod: PeriodType =
        tt.code.toUpperCase() === 'GTGT' ? company.filingFrequency : tt.defaultPeriodType;
      return effectivePeriod === targetPeriodType;
    });
  };

  // Compute all urgent unsubmitted items (<= 10 days remaining or overdue, across current year's deadlines)
  const urgentUnsubmittedList = useMemo(() => {
    const items: {
      company: Company;
      taxType: TaxType;
      periodType: PeriodType;
      periodKey: string;
      dueDate: string;
      daysRemaining: number;
      filing?: TaxFiling;
    }[] = [];

    const filingMap = new Map<string, TaxFiling>();
    taxFilings
      .filter((f) => f.year === year)
      .forEach((f) => filingMap.set(`${f.companyId}_${f.taxTypeId}_${f.periodKey}`, f));

    deadlineMap.forEach((dl) => {
      const days = calcDaysRemaining(dl.dueDate);
      // Flag deadlines within 10 days (including overdue up to -90 days so recent overdue ones also show)
      if (days > 10 || days < -90) return;

      scopedCompanies.forEach((c) => {
        if (c.status === 'TAM_DUNG') return;
        const tts = getTaxTypesForCompany(c, dl.periodType);
        tts.forEach((tt) => {
          const fil = filingMap.get(`${c.id}_${tt.id}_${dl.periodKey}`);
          const isSubmitted = Boolean(fil?.submittedPending || fil?.accepted);
          if (!isSubmitted) {
            items.push({
              company: c,
              taxType: tt,
              periodType: dl.periodType,
              periodKey: dl.periodKey,
              dueDate: dl.dueDate,
              daysRemaining: days,
              filing: fil,
            });
          }
        });
      });
    });

    return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [deadlineMap, scopedCompanies, taxTypes, taxFilings, year]);

  const urgentCompanyIdsInCurrentPeriod = useMemo(() => {
    const set = new Set<string>();
    urgentUnsubmittedList.forEach((u) => {
      if (u.periodType === periodType && u.periodKey === periodKey) {
        set.add(u.company.id);
      }
    });
    return set;
  }, [urgentUnsubmittedList, periodType, periodKey]);

  const urgentCompanySetAll = useMemo(
    () => new Set(urgentUnsubmittedList.map((u) => u.company.id)),
    [urgentUnsubmittedList]
  );

  // Build filing lookup for current year + periodKey
  const filingLookup = useMemo(() => {
    const map = new Map<string, TaxFiling>();
    taxFilings.forEach((f) => {
      if (f.year === year && f.periodKey === periodKey) {
        map.set(`${f.companyId}_${f.taxTypeId}`, f);
      }
    });
    return map;
  }, [taxFilings, year, periodKey]);

  // Company rows with their applicable tax types in the current period tab
  const companyRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedCompanies
      .map((c) => {
        let applicableTaxTypes = getTaxTypesForCompany(c, periodType);
        if (selectedTaxTypeId !== 'ALL') {
          applicableTaxTypes = applicableTaxTypes.filter((tt) => tt.id === selectedTaxTypeId);
        }
        return { company: c, taxTypes: applicableTaxTypes };
      })
      .filter(({ company: c, taxTypes: tts }) => {
        if (tts.length === 0) return false;
        if (onlyUrgentAlert && !urgentCompanySetAll.has(c.id)) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.internalCode.toLowerCase().includes(q) ||
          c.taxCode.toLowerCase().includes(q) ||
          c.assignedStaffName.toLowerCase().includes(q) ||
          tts.some((t) => t.code.toLowerCase().includes(q) || t.name.toLowerCase().includes(q))
        );
      });
  }, [scopedCompanies, taxTypes, periodType, selectedTaxTypeId, onlyUrgentAlert, urgentCompanySetAll, search]);

  const pagedCompanyRows = useMemo(
    () => paginateSlice(companyRows, currentPage, pageSize),
    [companyRows, currentPage, pageSize]
  );

  const stats = useMemo(() => {
    let totalFilings = 0;
    let bangKe = 0;
    let toKhai = 0;
    let pending = 0;
    let accepted = 0;
    companyRows.forEach(({ company: c, taxTypes: tts }) => {
      tts.forEach((tt) => {
        totalFilings++;
        const f = filingLookup.get(`${c.id}_${tt.id}`);
        if (f?.hasBangKe) bangKe++;
        if (f?.hasToKhai) toKhai++;
        if (f?.submittedPending) pending++;
        if (f?.accepted) accepted++;
      });
    });
    return {
      companies: companyRows.length,
      totalFilings,
      bangKe,
      toKhai,
      pending,
      accepted,
    };
  }, [companyRows, filingLookup]);

  const canModifyFiling = (existing?: TaxFiling) => (existing ? canEdit : canAdd);

  const toggleStage = async (
    company: Company,
    taxType: TaxType,
    stage: 'hasBangKe' | 'hasToKhai' | 'submittedPending' | 'accepted'
  ) => {
    const current = filingLookup.get(`${company.id}_${taxType.id}`);
    if (!canModifyFiling(current)) return;

    const next = {
      hasBangKe: current?.hasBangKe ?? false,
      hasToKhai: current?.hasToKhai ?? false,
      submittedPending: current?.submittedPending ?? false,
      accepted: current?.accepted ?? false,
    };
    const nextVal = !next[stage];
    next[stage] = nextVal;

    if (stage === 'accepted' && nextVal) {
      next.hasBangKe = true;
      next.hasToKhai = true;
      next.submittedPending = false;
    } else if (stage === 'submittedPending' && nextVal) {
      next.hasBangKe = true;
      next.hasToKhai = true;
      next.accepted = false;
    } else if (stage === 'hasToKhai' && nextVal) {
      next.hasBangKe = true;
    }

    await upsertTaxFiling(
      {
        companyId: company.id,
        taxTypeId: taxType.id,
        year,
        periodType,
        periodKey,
        ...next,
        note: current?.note ?? '',
        responsibleStaffName: current?.responsibleStaffName || company.assignedStaffName || '',
        performerNames: current?.performerNames || company.performerNames || [],
      },
      company.name
    );
  };

  const saveInlineNote = async (company: Company, taxType: TaxType) => {
    const current = filingLookup.get(`${company.id}_${taxType.id}`);
    if (!canModifyFiling(current)) return;

    await upsertTaxFiling(
      {
        companyId: company.id,
        taxTypeId: taxType.id,
        year,
        periodType,
        periodKey,
        hasBangKe: current?.hasBangKe ?? false,
        hasToKhai: current?.hasToKhai ?? false,
        submittedPending: current?.submittedPending ?? false,
        accepted: current?.accepted ?? false,
        note: noteDraft,
        responsibleStaffName: current?.responsibleStaffName || company.assignedStaffName || '',
        performerNames: current?.performerNames || company.performerNames || [],
      },
      company.name
    );
    setEditingNoteKey(null);
  };

  const openCompanyTaxConfigModal = (c: Company) => {
    const draft: Record<string, CompanyTaxTypeConfig> = {};
    taxTypes.forEach((tt) => {
      const existing = c.taxTypeConfigs?.[tt.id];
      if (existing) {
        draft[tt.id] = { ...existing };
      } else {
        const applies = tt.applyToAll || tt.companyIds.includes(c.id);
        const effPeriod = tt.code.toUpperCase() === 'GTGT' ? c.filingFrequency : tt.defaultPeriodType;
        draft[tt.id] = { enabled: applies, periodType: effPeriod };
      }
    });
    setCompanyTaxDraft(draft);
    setCompanyTaxModal(c);
  };

  const handleSaveCompanyTaxConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyTaxModal) return;
    await updateCompany(companyTaxModal.id, {
      taxTypeConfigs: companyTaxDraft,
    });
    setCompanyTaxModal(null);
  };

  const openDeadlineModal = () => {
    const list = Array.from(deadlineMap.values()).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    setDeadlineDrafts(list);
    setDeadlineModalOpen(true);
  };

  const handleSaveDeadlines = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveTaxDeadlines(deadlineDrafts);
    setDeadlineModalOpen(false);
  };

  const openNewTaxType = () => {
    setEditingType(null);
    setTypeForm({
      code: '',
      name: '',
      defaultPeriodType: periodType,
      applyToAll: false,
      companyIds: [],
      active: true,
    });
    setConfigOpen(true);
  };

  const openEditTaxType = (tt: TaxType) => {
    setEditingType(tt);
    setTypeForm({
      code: tt.code,
      name: tt.name,
      defaultPeriodType: tt.defaultPeriodType,
      applyToAll: tt.applyToAll,
      companyIds: [...tt.companyIds],
      active: tt.active,
    });
    setConfigOpen(true);
  };

  const handleSaveTaxType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!typeForm.code.trim() || !typeForm.name.trim()) return;
    if (editingType) {
      await updateTaxType(editingType.id, typeForm);
    } else {
      await createTaxType(typeForm);
    }
    setConfigOpen(false);
  };

  const toggleCompanyInType = (companyId: string) => {
    setTypeForm((prev) => ({
      ...prev,
      companyIds: prev.companyIds.includes(companyId)
        ? prev.companyIds.filter((id) => id !== companyId)
        : [...prev.companyIds, companyId],
    }));
  };

  const taxColorMap = useMemo(() => {
    const map = new Map<string, (typeof TAX_COLOR_PALETTE)[number]>();
    taxTypes.forEach((tt, idx) => {
      map.set(tt.id, TAX_COLOR_PALETTE[idx % TAX_COLOR_PALETTE.length]);
    });
    return map;
  }, [taxTypes]);

  return (
    <div className="space-y-4">
      {/* 10-Day Deadline Alert Banner */}
      {urgentUnsubmittedList.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-rose-900">
                  Cảnh báo: Có {urgentCompanySetAll.size} đơn vị ({urgentUnsubmittedList.length} tờ khai) còn ≤ 10 ngày là hết hạn hoặc đã quá hạn nhưng CHƯA NỘP!
                </h3>
                <p className="text-sm text-rose-800 mt-0.5">
                  Kiểm tra ngay các đơn vị sắp đến hạn nộp tờ khai năm {year} để tránh bị phạt chậm nộp.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowUrgentDrawer((v) => !v)}
                className="px-3.5 py-2 text-sm font-bold text-rose-900 bg-white border border-rose-300 hover:bg-rose-100 rounded-lg transition-colors"
              >
                {showUrgentDrawer ? 'Thu gọn danh sách' : 'Xem chi tiết cảnh báo'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOnlyUrgentAlert((v) => !v);
                  setCurrentPage(1);
                }}
                className={`px-3.5 py-2 text-sm font-bold rounded-lg border transition-colors ${
                  onlyUrgentAlert
                    ? 'bg-rose-700 text-white border-rose-800'
                    : 'bg-rose-100 text-rose-900 border-rose-300 hover:bg-rose-200'
                }`}
              >
                {onlyUrgentAlert ? 'Đang lọc: Sắp hết hạn' : 'Lọc danh sách sắp hết hạn'}
              </button>
            </div>
          </div>

          {showUrgentDrawer && (
            <div className="bg-white border border-rose-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-rose-100/70 text-rose-900 border-b border-rose-200">
                  <tr>
                    <th className="px-3 py-2 font-bold">Đơn vị</th>
                    <th className="px-3 py-2 font-bold">Loại tờ khai</th>
                    <th className="px-3 py-2 font-bold">Kỳ</th>
                    <th className="px-3 py-2 font-bold">Hạn nộp</th>
                    <th className="px-3 py-2 font-bold">Cảnh báo</th>
                    <th className="px-3 py-2 font-bold text-right">Đi tới kỳ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rose-100">
                  {urgentUnsubmittedList.slice(0, 60).map((u, i) => (
                    <tr key={`${u.company.id}_${u.taxType.id}_${u.periodKey}_${i}`} className="hover:bg-rose-50/50">
                      <td className="px-3 py-2 font-bold text-slate-900">
                        {u.company.internalCode} · {u.company.name}
                      </td>
                      <td className="px-3 py-2 font-semibold text-blue-900">
                        {u.taxType.code} ({u.taxType.name})
                      </td>
                      <td className="px-3 py-2 font-bold">
                        {u.periodKey}/{year}
                      </td>
                      <td className="px-3 py-2 tabular-nums">{formatVnDate(u.dueDate)}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`font-bold ${
                            u.daysRemaining < 0 ? 'text-red-700' : 'text-amber-800'
                          }`}
                        >
                          {u.daysRemaining < 0
                            ? `Quá hạn ${Math.abs(u.daysRemaining)} ngày`
                            : u.daysRemaining === 0
                            ? 'Hết hạn HÔM NAY'
                            : `Còn ${u.daysRemaining} ngày`}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setPeriodType(u.periodType);
                            setPeriodKey(u.periodKey);
                            setSelectedTaxTypeId('ALL');
                            setSearch(u.company.internalCode);
                          }}
                          className="px-2.5 py-1 text-xs font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded"
                        >
                          Mở kỳ này
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Top Period Tabs (Tháng / Quý / Năm) + Period Selector + Deadline Display */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Period Type Tabs on top row */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center bg-slate-100 p-1 rounded-lg">
              {(['THANG', 'QUY', 'NAM'] as PeriodType[]).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => handlePeriodTypeChange(pt)}
                  className={`px-4 py-2 rounded-md text-sm font-bold transition-colors whitespace-nowrap ${
                    periodType === pt
                      ? 'bg-blue-800 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {PERIOD_TAB_LABELS[pt]}
                </button>
              ))}
            </div>

            {/* Dynamic Time Selector: ONLY T1-T12 for Tháng, Q1-Q4 for Quý, Cả năm for Năm */}
            <div className="flex items-center gap-2">
              <select
                value={year}
                onChange={(e) => {
                  setYear(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="px-3 py-2 text-sm font-bold border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {[2024, 2025, 2026, 2027, 2028].map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </select>

              {periodType === 'THANG' && (
                <select
                  value={periodKey}
                  onChange={(e) => {
                    setPeriodKey(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-2 text-sm font-bold border border-blue-300 rounded-lg bg-blue-50 text-blue-900"
                >
                  {MONTHS_LIST.map((m) => (
                    <option key={m} value={m}>
                      Tháng {m.slice(1)} ({m})
                    </option>
                  ))}
                </select>
              )}

              {periodType === 'QUY' && (
                <select
                  value={periodKey}
                  onChange={(e) => {
                    setPeriodKey(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-2 text-sm font-bold border border-emerald-300 rounded-lg bg-emerald-50 text-emerald-900"
                >
                  {QUARTERS_LIST.map((q) => (
                    <option key={q} value={q}>
                      Quý {q.slice(1)} ({q})
                    </option>
                  ))}
                </select>
              )}

              {periodType === 'NAM' && (
                <span className="px-3.5 py-2 text-sm font-bold border border-purple-300 rounded-lg bg-purple-50 text-purple-900">
                  Cả năm {year}
                </span>
              )}
            </div>

            {/* Deadline Status Box */}
            <div
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-semibold ${
                currentDaysRemaining < 0
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : currentDaysRemaining <= 10
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span>
                Hạn nộp: <strong>{formatVnDate(currentDueDate)}</strong> ·{' '}
                {currentDaysRemaining < 0
                  ? `Đã qua hạn ${Math.abs(currentDaysRemaining)} ngày`
                  : currentDaysRemaining === 0
                  ? 'Hết hạn hôm nay'
                  : `Còn ${currentDaysRemaining} ngày`}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={openDeadlineModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors whitespace-nowrap"
              >
                <CalendarClock className="w-4 h-4" />
                Điều chỉnh hạn nộp
              </button>
            )}
            {canAdd && (
              <button
                type="button"
                onClick={openNewTaxType}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <Settings2 className="w-4 h-4" />
                Thêm / Sửa loại tờ khai
              </button>
            )}
          </div>
        </div>

        {/* Search + Tax Type Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-600">Lọc loại tờ khai:</span>
            <button
              type="button"
              onClick={() => {
                setSelectedTaxTypeId('ALL');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 text-sm font-bold rounded-lg border transition-colors ${
                selectedTaxTypeId === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Tất cả tờ khai phải nộp
            </button>
            {taxTypes.map((tt) => {
              const isSel = selectedTaxTypeId === tt.id;
              const col = taxColorMap.get(tt.id);
              return (
                <div key={tt.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTaxTypeId(tt.id);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 text-sm font-bold rounded-lg border transition-colors whitespace-nowrap ${
                      isSel
                        ? 'bg-slate-900 text-white border-slate-900'
                        : `${col?.bg || 'bg-white'} ${col?.text || 'text-slate-800'} ${col?.border || 'border-slate-200'} hover:opacity-90`
                    }`}
                  >
                    {tt.code}
                  </button>
                  {isSel && canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditTaxType(tt)}
                      title="Cấu hình loại tờ khai này"
                      className="ml-1 p-1.5 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Tìm mã CT, tên công ty, MST, NV..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Progress Summary Line */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-slate-700">
        <div>
          Đang xem: <strong className="text-slate-900">{PERIOD_TAB_LABELS[periodType]}</strong> · Kỳ{' '}
          <strong className="text-blue-900">
            {periodKey}/{year}
          </strong>
        </div>
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <span>
            Đơn vị: <strong>{stats.companies}</strong>
          </span>
          <span>
            Tổng tờ khai phải nộp: <strong>{stats.totalFilings}</strong>
          </span>
          <span>
            Có bảng kê: <strong>{stats.bangKe}</strong>
          </span>
          <span>
            Có tờ khai: <strong className="text-blue-800">{stats.toKhai}</strong>
          </span>
          <span>
            Chờ chấp nhận: <strong className="text-amber-800">{stats.pending}</strong>
          </span>
          <span>
            Đã chấp nhận: <strong className="text-emerald-800">{stats.accepted}</strong>
          </span>
        </div>
      </div>

      {/* Multi-Tax-Type Per-Company Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {companyRows.length === 0 ? (
          <div className="p-10 text-center text-base text-slate-600">
            Không có đơn vị nào phát sinh tờ khai trong <strong>{PERIOD_TAB_LABELS[periodType]}</strong> ({periodKey}/{year}).
            <div className="text-sm text-slate-500 mt-1">
              Bạn có thể bấm nút <strong>Cấu hình tờ khai</strong> trên từng công ty hoặc <strong>Thêm / Sửa loại tờ khai</strong> để gán GTGT theo Tháng/Quý linh hoạt.
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100 text-slate-800 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 font-bold text-center w-12">STT</th>
                    <th className="px-3 py-3 font-bold min-w-[230px]">Công ty / Số tờ khai phải nộp</th>
                    <th className="px-3 py-3 font-bold min-w-[180px]">Loại tờ khai</th>
                    <th className="px-3 py-3 font-bold min-w-[160px]">Phụ trách / Thực hiện</th>
                    <th className="px-2 py-3 font-bold text-center w-24">Bảng kê</th>
                    <th className="px-2 py-3 font-bold text-center w-24">Tờ khai</th>
                    <th className="px-2 py-3 font-bold text-center w-28">Đã nộp chờ CN</th>
                    <th className="px-2 py-3 font-bold text-center w-28">Đã chấp nhận</th>
                    <th className="px-3 py-3 font-bold min-w-[180px]">Ghi chú kê khai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pagedCompanyRows.map(({ company: c, taxTypes: tts }, compIdx) => {
                    const acceptedInCompany = tts.filter(
                      (tt) => filingLookup.get(`${c.id}_${tt.id}`)?.accepted
                    ).length;
                    const isUrgentCompany = urgentCompanyIdsInCurrentPeriod.has(c.id);

                    return tts.map((tt, ttIdx) => {
                      const f = filingLookup.get(`${c.id}_${tt.id}`);
                      const editable = canModifyFiling(f);
                      const noteKey = `${c.id}_${tt.id}`;
                      const isEditingThisNote = editingNoteKey === noteKey;
                      const taxColor = taxColorMap.get(tt.id);

                      const rowBg = f?.accepted
                        ? 'bg-emerald-50/45'
                        : f?.submittedPending
                        ? 'bg-amber-50/45'
                        : isUrgentCompany && currentDaysRemaining <= 10
                        ? 'bg-rose-50/45'
                        : compIdx % 2 === 1
                        ? 'bg-slate-50/60'
                        : 'bg-white';

                      const respName = f?.responsibleStaffName || c.assignedStaffName || '';
                      const perfNames = f?.performerNames || c.performerNames || [];

                      return (
                        <tr key={`${c.id}_${tt.id}`} className={`${rowBg} hover:bg-blue-50/35 transition-colors`}>
                          {ttIdx === 0 && (
                            <>
                              <td
                                rowSpan={tts.length}
                                className="px-3 py-3 text-center tabular-nums font-bold text-slate-600 align-top border-r border-slate-100"
                              >
                                {c.orderIndex}
                              </td>
                              <td
                                rowSpan={tts.length}
                                className="px-3 py-3 align-top border-r border-slate-100"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() => onInspectCompany(c)}
                                      className="font-bold text-blue-950 hover:text-blue-700 text-left text-[15px]"
                                    >
                                      {c.internalCode} · {c.name}
                                    </button>
                                    <div className="text-xs text-slate-600 mt-0.5">
                                      MST: <strong className="tabular-nums">{c.taxCode || '—'}</strong>
                                      {c.status === 'TAM_DUNG' && (
                                        <span className="ml-2 text-amber-800 font-bold">(Tạm dừng)</span>
                                      )}
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold">
                                        Phải nộp: {tts.length} loại tờ khai
                                      </span>
                                      <span
                                        className={`font-bold ${
                                          acceptedInCompany === tts.length
                                            ? 'text-emerald-700'
                                            : 'text-slate-600'
                                        }`}
                                      >
                                        Xong {acceptedInCompany}/{tts.length}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {canEdit && (
                                    <button
                                      type="button"
                                      onClick={() => openCompanyTaxConfigModal(c)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded"
                                    >
                                      <SlidersHorizontal className="w-3.5 h-3.5" />
                                      Chọn tờ khai & Tháng/Quý
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setContactCompany(c)}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    CB Thuế
                                    {(taxOfficerCountByCompany.get(c.id) || 0) > 0 && (
                                      <span>({taxOfficerCountByCompany.get(c.id)})</span>
                                    )}
                                  </button>
                                </div>
                              </td>
                            </>
                          )}

                          {/* Tax Type Label with Distinct Color */}
                          <td className="px-3 py-2.5">
                            <div
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-bold ${taxColor?.bg || 'bg-slate-50'} ${taxColor?.text || 'text-slate-800'} ${taxColor?.border || 'border-slate-200'}`}
                            >
                              <span>{tt.code}</span>
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5">{tt.name}</div>
                          </td>

                          {/* Responsible & Performers per filing */}
                          <td className="px-3 py-2.5">
                            <div className="flex items-start justify-between gap-1">
                              <div className="text-xs space-y-0.5">
                                <div>
                                  <span className="text-slate-500">PT:</span>{' '}
                                  <strong className="text-slate-900">{respName || '—'}</strong>
                                </div>
                                <div>
                                  <span className="text-slate-500">TH:</span>{' '}
                                  <span className="text-slate-800 font-medium">
                                    {perfNames.length > 0 ? perfNames.join(', ') : '—'}
                                  </span>
                                </div>
                              </div>
                              {editable && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStaffModalTarget({
                                      company: c,
                                      taxType: tt,
                                      filing: f,
                                      responsible: respName,
                                      performers: perfNames,
                                    })
                                  }
                                  title="Chọn người phụ trách & người thực hiện tờ khai này"
                                  className="p-1 text-blue-700 hover:bg-blue-100 rounded shrink-0"
                                >
                                  <Users className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>

                          {/* 4 Visual Checkbox Stages */}
                          {(
                            [
                              { key: 'hasBangKe', activeClass: 'bg-slate-800 border-slate-800 text-white' },
                              { key: 'hasToKhai', activeClass: 'bg-blue-700 border-blue-700 text-white' },
                              { key: 'submittedPending', activeClass: 'bg-amber-600 border-amber-600 text-white' },
                              { key: 'accepted', activeClass: 'bg-emerald-700 border-emerald-700 text-white' },
                            ] as const
                          ).map((stage) => {
                            const checked = Boolean(f?.[stage.key]);
                            return (
                              <td key={stage.key} className="px-2 py-2.5 text-center">
                                <button
                                  type="button"
                                  disabled={!editable}
                                  onClick={() => toggleStage(c, tt, stage.key)}
                                  aria-label={`${stage.key} - ${c.name} - ${tt.code}`}
                                  className={`w-7 h-7 rounded-md border inline-flex items-center justify-center transition-colors ${
                                    checked
                                      ? stage.activeClass
                                      : 'bg-white border-slate-300 text-transparent hover:border-slate-500'
                                  } ${!editable ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                                >
                                  <Check className="w-4 h-4 stroke-[2.75]" />
                                </button>
                              </td>
                            );
                          })}

                          {/* Inline Note */}
                          <td className="px-3 py-2.5">
                            {isEditingThisNote ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') saveInlineNote(c, tt);
                                    if (e.key === 'Escape') setEditingNoteKey(null);
                                  }}
                                  autoFocus
                                  placeholder="Khấu trừ, chậm nộp, BS..."
                                  className="w-full px-2 py-1 text-sm border border-blue-500 rounded-md focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => saveInlineNote(c, tt)}
                                  className="px-2.5 py-1 text-xs font-bold bg-blue-700 text-white rounded-md"
                                >
                                  Lưu
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!editable}
                                onClick={() => {
                                  setEditingNoteKey(noteKey);
                                  setNoteDraft(f?.note || '');
                                }}
                                className="w-full text-left text-slate-700 hover:text-slate-900 min-h-[26px] flex items-center justify-between gap-2 group"
                              >
                                <span className={f?.note ? 'text-slate-900' : 'text-slate-400 italic'}>
                                  {f?.note || (editable ? 'Thêm ghi chú...' : '—')}
                                </span>
                                {editable && (
                                  <Edit3 className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 shrink-0" />
                                )}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    });
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              totalItems={companyRows.length}
              currentPage={currentPage}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              itemLabel="đơn vị"
            />
          </>
        )}
      </div>

      {/* Per-Company Flexible Tax Types & Period Config Modal */}
      {companyTaxModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setCompanyTaxModal(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[88vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Cấu hình tờ khai cho {companyTaxModal.internalCode}
                </h3>
                <p className="text-sm text-slate-600">{companyTaxModal.name}</p>
              </div>
              <button type="button" onClick={() => setCompanyTaxModal(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveCompanyTaxConfig} className="overflow-y-auto p-6 space-y-3">
              <p className="text-sm text-slate-600">
                Chọn linh hoạt từng loại tờ khai mà đơn vị này phải nộp và kỳ kê khai tương ứng (Tháng / Quý / Năm):
              </p>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {taxTypes.map((tt) => {
                  const cfg = companyTaxDraft[tt.id] || {
                    enabled: false,
                    periodType: tt.defaultPeriodType,
                  };
                  return (
                    <div key={tt.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <label className="flex items-center gap-3 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={cfg.enabled}
                          onChange={(e) =>
                            setCompanyTaxDraft((prev) => ({
                              ...prev,
                              [tt.id]: { ...cfg, enabled: e.target.checked },
                            }))
                          }
                          className="w-4 h-4 rounded border-slate-300"
                        />
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{tt.code}</div>
                          <div className="text-xs text-slate-600">{tt.name}</div>
                        </div>
                      </label>
                      <select
                        disabled={!cfg.enabled}
                        value={cfg.periodType}
                        onChange={(e) =>
                          setCompanyTaxDraft((prev) => ({
                            ...prev,
                            [tt.id]: { ...cfg, periodType: e.target.value as PeriodType },
                          }))
                        }
                        className="px-3 py-1.5 text-sm font-semibold border border-slate-300 rounded-lg bg-white disabled:opacity-40"
                      >
                        <option value="THANG">Theo Tháng</option>
                        <option value="QUY">Theo Quý</option>
                        <option value="NAM">Theo Năm</option>
                      </select>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCompanyTaxModal(null)}
                  className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Lưu cấu hình đơn vị
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-Filing Staff Assignment Modal */}
      {staffModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setStaffModalTarget(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Phân công kê khai tờ khai</h3>
                <p className="text-sm text-slate-600">
                  {staffModalTarget.company.internalCode} · {staffModalTarget.taxType.code} ({periodKey}/{year})
                </p>
              </div>
              <button type="button" onClick={() => setStaffModalTarget(null)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <StaffAssignmentFields
              staff={staff}
              responsibleName={staffModalTarget.responsible}
              performerNames={staffModalTarget.performers}
              onChangeResponsible={(val) =>
                setStaffModalTarget((prev) => (prev ? { ...prev, responsible: val } : null))
              }
              onChangePerformers={(names) =>
                setStaffModalTarget((prev) => (prev ? { ...prev, performers: names } : null))
              }
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStaffModalTarget(null)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { company, taxType, filing, responsible, performers } = staffModalTarget;
                  await upsertTaxFiling(
                    {
                      companyId: company.id,
                      taxTypeId: taxType.id,
                      year,
                      periodType,
                      periodKey,
                      hasBangKe: filing?.hasBangKe ?? false,
                      hasToKhai: filing?.hasToKhai ?? false,
                      submittedPending: filing?.submittedPending ?? false,
                      accepted: filing?.accepted ?? false,
                      note: filing?.note ?? '',
                      responsibleStaffName: responsible,
                      performerNames: performers,
                    },
                    company.name
                  );
                  setStaffModalTarget(null);
                }}
                className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                Lưu phân công
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Deadline Adjustment Modal */}
      {deadlineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDeadlineModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Cài đặt & Điều chỉnh tay hạn nộp tờ khai năm {year}
                </h3>
                <p className="text-sm text-slate-600">
                  Điều chỉnh ngày hết hạn thực tế theo ngày nghỉ/lễ hoặc gia hạn của cơ quan Thuế
                </p>
              </div>
              <button type="button" onClick={() => setDeadlineModalOpen(false)}>
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveDeadlines} className="overflow-y-auto p-6 space-y-4">
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {deadlineDrafts.map((dl, idx) => (
                  <div key={dl.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-[170px]">
                      <span className="font-bold text-slate-900 text-sm">
                        {dl.periodType === 'THANG'
                          ? `Tháng ${dl.periodKey.slice(1)}/${dl.year}`
                          : dl.periodType === 'QUY'
                          ? `Quý ${dl.periodKey.slice(1)}/${dl.year}`
                          : `Cả năm ${dl.year}`}
                      </span>
                      <div className="text-xs text-slate-500">{dl.note}</div>
                    </div>
                    <input
                      type="date"
                      value={dl.dueDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDeadlineDrafts((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, dueDate: val } : item))
                        );
                      }}
                      className="px-3 py-1.5 text-sm font-semibold border border-slate-300 rounded-lg"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeadlineModalOpen(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                >
                  Lưu tất cả hạn nộp
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Tax Type & Company Assignment Modal */}
      {configOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setConfigOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[88vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingType ? `Cấu hình loại tờ khai: ${editingType.code}` : 'Thêm loại tờ khai mới'}
              </h3>
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTaxType} className="overflow-y-auto p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Mã tờ khai *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    placeholder="VD: BVMT, MON_BAI, TTDB"
                    value={typeForm.code}
                    onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Kỳ kê khai mặc định
                  </label>
                  <select
                    value={typeForm.defaultPeriodType}
                    onChange={(e) =>
                      setTypeForm({ ...typeForm, defaultPeriodType: e.target.value as PeriodType })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
                  >
                    <option value="THANG">Theo Tháng</option>
                    <option value="QUY">Theo Quý</option>
                    <option value="NAM">Theo Năm</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Tên đầy đủ loại tờ khai *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  placeholder="VD: Tờ khai thuế Bảo vệ môi trường (01/TBVMT)"
                  value={typeForm.name}
                  onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={typeForm.applyToAll}
                    onChange={(e) => setTypeForm({ ...typeForm, applyToAll: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  Áp dụng mặc định cho tất cả công ty trong danh sách
                </label>

                {!typeForm.applyToAll && (
                  <div className="space-y-2">
                    <div className="text-sm font-semibold text-slate-700">
                      Chọn các {ENTITY_TYPE_LABELS[entityScope]} cần kê khai tờ khai này (
                      {typeForm.companyIds.filter((id) => scopedCompanyIds.has(id)).length} đã chọn):
                    </div>
                    <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {scopedCompanies.map((c) => {
                        const checked = typeForm.companyIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className="flex items-center justify-between px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm"
                          >
                            <span className="flex items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleCompanyInType(c.id)}
                                className="rounded border-slate-300"
                              />
                              <span className="font-bold text-slate-800">{c.internalCode}</span>
                              <span className="text-slate-700">{c.name}</span>
                            </span>
                            <span className="text-xs text-slate-500">
                              {c.filingFrequency === 'THANG' ? 'Tháng' : 'Quý'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                {editingType && canDelete ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteTaxType(editingType.id);
                      setConfigOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                    Xóa loại này
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfigOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    <Plus className="w-4 h-4" />
                    {editingType ? 'Lưu cấu hình' : 'Tạo loại tờ khai'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tax Officers & Guides Modal */}
      <AgencyContactsModal
        company={contactCompany}
        defaultDepartment="CAN_BO_THUE"
        onClose={() => setContactCompany(null)}
      />
    </div>
  );
};
