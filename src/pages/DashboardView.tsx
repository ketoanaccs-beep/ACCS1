import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowRight,
  Building2,
  ClipboardCheck,
  Database,
  Landmark,
  ListTodo,
  PauseCircle,
  UserCheck,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  ACTION_LABELS,
  Company,
  EntityType,
  MODULE_LABELS,
  NavSection,
  PeriodType,
  TASK_STATUS_LABELS,
} from '../types/models';
import {
  buildDefaultDeadlinesForYear,
  calcDaysRemaining,
  formatVnDate,
} from '../data/vietnamBanks';

interface DashboardViewProps {
  onNavigate: (section: NavSection, scope?: EntityType) => void;
  onInspectCompany: (company: Company) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onInspectCompany,
}) => {
  const { currentAccount, isAdmin } = useAuth();
  const {
    companies,
    dailyTasks,
    bankAccounts,
    taxTypes,
    taxFilings,
    taxDeadlines,
    agencyContacts,
    activityLogs,
    seeding,
    seedSampleWorkspace,
  } = useWorkspace();

  const today = new Date().toISOString().slice(0, 10);
  const currentYear = new Date().getFullYear();

  const activeCompanies = companies.filter((c) => c.status === 'DANG_HOAT_DONG');
  const pausedCompanies = companies.filter((c) => c.status === 'TAM_DUNG');
  const expiredCompanies = companies.filter((c) => c.status === 'HET_HOP_DONG');
  const monthlyCompanies = activeCompanies.filter((c) => c.filingFrequency === 'THANG');
  const loanMissingCompanies = activeCompanies.filter(
    (c) => c.hasLoan && c.loanDocStatus === 'THIEU_HO_SO'
  );
  const debtNotSentCompanies = activeCompanies.filter((c) => !c.debtReconciliationSent);

  // Build <= 10-day unsubmitted tax filing warnings across active companies (Req #9)
  const urgentTaxAlerts = useMemo(() => {
    const yearDeadlines =
      taxDeadlines.filter((d) => d.year === currentYear).length > 0
        ? taxDeadlines.filter((d) => d.year === currentYear)
        : buildDefaultDeadlinesForYear(currentYear);

    const activeTypes = taxTypes.filter((t) => t.active);
    const items: {
      company: Company;
      taxTypeName: string;
      periodLabel: string;
      dueDate: string;
      daysLeft: number;
    }[] = [];

    const checkCompanyApplies = (c: Company, ttId: string, defaultPT: PeriodType) => {
      const cfg = c.taxTypeConfigs?.[ttId];
      if (cfg) {
        return cfg.enabled ? cfg.periodType : null;
      }
      const tt = activeTypes.find((t) => t.id === ttId);
      if (!tt) return null;
      if (!tt.applyToAll && !tt.companyIds.includes(c.id)) return null;
      return defaultPT === 'NAM' ? 'NAM' : c.filingFrequency === 'THANG' ? 'THANG' : 'QUY';
    };

    yearDeadlines.forEach((dl) => {
      const daysLeft = calcDaysRemaining(dl.dueDate, today);
      if (daysLeft > 10 || daysLeft < -60) return;

      activeCompanies.forEach((c) => {
        activeTypes.forEach((tt) => {
          const effectivePT = checkCompanyApplies(c, tt.id, tt.defaultPeriodType);
          if (effectivePT !== dl.periodType) return;
          const f = taxFilings.find(
            (x) =>
              x.companyId === c.id &&
              x.taxTypeId === tt.id &&
              x.year === dl.year &&
              x.periodKey === dl.periodKey
          );
          const isSubmitted = Boolean(f && (f.submittedPending || f.accepted));
          if (!isSubmitted) {
            items.push({
              company: c,
              taxTypeName: tt.code || tt.name,
              periodLabel:
                dl.periodType === 'NAM' ? `Năm ${dl.year}` : `${dl.periodKey}/${dl.year}`,
              dueDate: dl.dueDate,
              daysLeft,
            });
          }
        });
      });
    });

    return items.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [activeCompanies, taxTypes, taxFilings, taxDeadlines, currentYear, today]);

  const urgentCompanyCount = useMemo(
    () => new Set(urgentTaxAlerts.map((a) => a.company.id)).size,
    [urgentTaxAlerts]
  );

  const isMyTask = (t: (typeof dailyTasks)[number]) =>
    t.assignedToUid === currentAccount?.id ||
    (Boolean(currentAccount?.shortName) &&
      t.assignedToName.includes(currentAccount?.shortName || ''));

  const myOpenTasks = dailyTasks.filter(
    (t) => isMyTask(t) && t.status !== 'DA_HOAN_THANH'
  );
  const overdueTasks = dailyTasks.filter(
    (t) => t.status !== 'DA_HOAN_THANH' && Boolean(t.dueDate) && t.dueDate < today
  );

  const acceptedFilingsCount = taxFilings.filter((f) => f.accepted).length;

  return (
    <div className="space-y-6">
      {/* Empty Database Quick Seed Banner for Admin */}
      {companies.length === 0 && isAdmin && (
        <div className="bg-white border border-blue-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Hệ thống chưa có dữ liệu doanh nghiệp
            </h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Bạn có thể bắt đầu thêm từng công ty thủ công ở mục Công ty & Hộ KD, hoặc khởi tạo ngay bộ dữ liệu mẫu kế toán đầy đủ để trải nghiệm toàn bộ quy trình.
            </p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={seedSampleWorkspace}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Đang khởi tạo...' : 'Khởi tạo dữ liệu mẫu'}
          </button>
        </div>
      )}

      {/* CRITICAL 10-DAY TAX DEADLINE ALERT (Req #9) */}
      {urgentTaxAlerts.length > 0 && (
        <div className="bg-red-50 border border-red-300 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-red-100/80 border-b border-red-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-red-900">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
              <div>
                <h2 className="text-base font-bold">
                  CẢNH BÁO HẠN NỘP TỜ KHAI: {urgentCompanyCount} công ty còn ≤ 10 ngày hoặc đã quá hạn nhưng CHƯA NỘP ({urgentTaxAlerts.length} tờ khai)
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tax')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-bold text-white bg-red-700 hover:bg-red-800 rounded-lg"
            >
              Xử lý kê khai ngay <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto bg-white">
            <table className="w-full text-sm text-left">
              <thead className="bg-red-50/70 text-red-950 border-b border-red-100">
                <tr>
                  <th className="px-4 py-2.5 font-bold w-24">Mã</th>
                  <th className="px-4 py-2.5 font-bold">Công ty / Hộ KD</th>
                  <th className="px-4 py-2.5 font-bold">Loại tờ khai</th>
                  <th className="px-4 py-2.5 font-bold">Kỳ</th>
                  <th className="px-4 py-2.5 font-bold">Hạn nộp</th>
                  <th className="px-4 py-2.5 font-bold">Còn lại</th>
                  <th className="px-4 py-2.5 font-bold">Phụ trách</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-red-100">
                {urgentTaxAlerts.slice(0, 8).map((a, i) => (
                  <tr key={`${a.company.id}-${a.taxTypeName}-${a.periodLabel}-${i}`} className="hover:bg-red-50/30">
                    <td className="px-4 py-2 font-bold text-slate-900">{a.company.internalCode}</td>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        onClick={() => onInspectCompany(a.company)}
                        className="font-bold text-slate-900 hover:text-blue-700 text-left"
                      >
                        {a.company.name}
                      </button>
                    </td>
                    <td className="px-4 py-2 font-bold text-blue-800">{a.taxTypeName}</td>
                    <td className="px-4 py-2 font-semibold">{a.periodLabel}</td>
                    <td className="px-4 py-2 tabular-nums">{formatVnDate(a.dueDate)}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-xs ${
                          a.daysLeft < 0
                            ? 'bg-red-700 text-white'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                      >
                        {a.daysLeft < 0
                          ? `Quá hạn ${Math.abs(a.daysLeft)} ngày`
                          : a.daysLeft === 0
                          ? 'Hết hạn hôm nay'
                          : `Còn ${a.daysLeft} ngày`}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-slate-700">
                      {a.company.assignedStaffName || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KPI Strip — 4 Equal Columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-600 text-sm font-semibold">
            <span>Đơn vị quản lý</span>
            <Building2 className="w-5 h-5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-3xl font-bold tabular-nums text-slate-900">
              {companies.length}
            </span>
            <div className="flex items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => onNavigate('companies', 'HO_KINH_DOANH')}
                className="text-amber-700 hover:underline font-bold whitespace-nowrap"
              >
                {companies.filter((c) => c.entityType === 'HO_KINH_DOANH').length} Hộ KD
              </button>
              <span className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => onNavigate('companies', 'DOANH_NGHIEP')}
                className="text-blue-700 hover:underline font-bold whitespace-nowrap"
              >
                {companies.filter((c) => c.entityType === 'DOANH_NGHIEP').length} DN
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('tax')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-600 text-sm font-semibold">
            <span>Kê khai thuế & Cảnh báo 10 ngày</span>
            <ClipboardCheck className="w-5 h-5 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-3xl font-bold tabular-nums text-amber-700">
              {urgentCompanyCount}
            </span>
            <span className="text-sm text-slate-600">
              đơn vị sát hạn · {acceptedFilingsCount} tờ khai xong
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('banks')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-600 text-sm font-semibold">
            <span>Ngân hàng & Hồ sơ vay</span>
            <Landmark className="w-5 h-5 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-3xl font-bold tabular-nums text-slate-900">
              {bankAccounts.length}
            </span>
            <span className="text-sm text-slate-600">
              TK ·{' '}
              <span className={loanMissingCompanies.length > 0 ? 'text-red-600 font-bold' : ''}>
                {loanMissingCompanies.length} thiếu HS vay
              </span>
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-600 text-sm font-semibold">
            <span>Công việc của tôi / Quá hạn</span>
            <ListTodo className="w-5 h-5 text-blue-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-3xl font-bold tabular-nums text-blue-700">
              {myOpenTasks.length}
            </span>
            <span className="text-sm text-slate-600">
              việc mở ·{' '}
              <span className={overdueTasks.length > 0 ? 'text-red-600 font-bold' : ''}>
                {overdueTasks.length} quá hạn
              </span>
            </span>
          </div>
        </button>
      </div>

      {/* Main Two-Column Operations Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          {/* My Tasks */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Công việc được phân công cho bạn
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Đầu việc đang mở giao cho {currentAccount?.displayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-1 text-sm font-bold text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                Mở bảng việc <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {myOpenTasks.length === 0 ? (
              <div className="p-8 text-center text-base text-slate-500">
                Hiện tại bạn không có công việc nào đang chờ xử lý.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myOpenTasks.slice(0, 6).map((task) => {
                  const isOverdue = Boolean(task.dueDate) && task.dueDate < today;
                  return (
                    <div
                      key={task.id}
                      onClick={() => onNavigate('tasks')}
                      className="px-5 py-3.5 hover:bg-slate-50 cursor-pointer flex items-start justify-between gap-4 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-base font-bold text-slate-900 truncate">
                          {task.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-600">
                          <span className="font-semibold text-slate-800">{task.companyName}</span>
                          <span>·</span>
                          <span className="tabular-nums">YC: {task.requestDate}</span>
                          <span>·</span>
                          <span className={`tabular-nums ${isOverdue ? 'text-red-600 font-bold' : ''}`}>
                            Hạn: {task.dueDate || 'Chưa đặt'}
                            {isOverdue ? ' (Quá hạn)' : ''}
                          </span>
                        </div>
                        {task.attentionNote && (
                          <div className="text-sm text-amber-800">
                            Chú ý: {task.attentionNote}
                          </div>
                        )}
                      </div>
                      <span className="text-sm font-bold text-slate-700 whitespace-nowrap shrink-0">
                        {TASK_STATUS_LABELS[task.status]}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Monthly Filing Companies List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Danh sách công ty kê khai theo Tháng ({monthlyCompanies.length})
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Theo dõi định kỳ hằng tháng
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tax')}
                className="inline-flex items-center gap-1 text-sm font-bold text-blue-700 hover:text-blue-800 whitespace-nowrap"
              >
                Vào kê khai <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {monthlyCompanies.length === 0 ? (
              <div className="p-6 text-center text-base text-slate-500">
                Chưa có công ty nào đăng ký kê khai theo tháng.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5 font-bold w-20">Mã</th>
                      <th className="px-4 py-2.5 font-bold">Tên công ty</th>
                      <th className="px-4 py-2.5 font-bold">MST</th>
                      <th className="px-4 py-2.5 font-bold">Phụ trách</th>
                      <th className="px-4 py-2.5 font-bold text-right">Hồ sơ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlyCompanies.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-bold text-slate-900">{c.internalCode}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{c.name}</td>
                        <td className="px-4 py-2.5 tabular-nums text-slate-600">
                          {c.taxCode || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {c.assignedStaffName || '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onInspectCompany(c)}
                            className="text-blue-700 hover:underline font-bold"
                          >
                            Xem / Trích xuất
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Risk Alerts + Recent Activity Log */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <AlertCircle className="w-5 h-5 text-amber-600" />
              Tổng hợp tình trạng lưu ý
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-700">Công việc chưa xong quá hạn</span>
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="font-bold text-red-600 hover:underline tabular-nums"
                >
                  {overdueTasks.length} việc
                </button>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-700 flex items-center gap-1.5">
                  <PauseCircle className="w-4 h-4 text-amber-600" /> DN đang tạm dừng
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('companies')}
                  className="font-bold text-amber-700 hover:underline tabular-nums"
                >
                  {pausedCompanies.length} đơn vị
                </button>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-700 flex items-center gap-1.5">
                  <Archive className="w-4 h-4 text-slate-500" /> Kho DN hết hợp đồng
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('companies')}
                  className="font-bold text-slate-800 hover:underline tabular-nums"
                >
                  {expiredCompanies.length} đơn vị
                </button>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-700">Thiếu hồ sơ vay ngân hàng</span>
                <button
                  type="button"
                  onClick={() => onNavigate('banks')}
                  className="font-bold text-amber-700 hover:underline tabular-nums"
                >
                  {loanMissingCompanies.length} đơn vị
                </button>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-700">Chưa gửi đối chiếu công nợ</span>
                <button
                  type="button"
                  onClick={() => onNavigate('banks')}
                  className="font-bold text-slate-800 hover:underline tabular-nums"
                >
                  {debtNotSentCompanies.length} đơn vị
                </button>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-700 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-indigo-600" /> Danh bạ Cán bộ QL
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('contacts')}
                  className="font-bold text-indigo-700 hover:underline tabular-nums"
                >
                  {agencyContacts.length} đầu mối
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Nhật ký hoạt động gần đây</h2>
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="text-sm font-bold text-blue-700 hover:underline"
              >
                Tất cả
              </button>
            </div>
            {activityLogs.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Chưa có nhật ký thao tác nào.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activityLogs.slice(0, 7).map((log) => (
                  <div key={log.id} className="px-4 py-3 text-sm space-y-1">
                    <div className="flex items-center justify-between gap-2 text-slate-500">
                      <span className="font-bold text-slate-900 truncate">{log.actorName}</span>
                      <span className="text-xs shrink-0 tabular-nums">
                        {log.createdAt?.toDate
                          ? log.createdAt.toDate().toLocaleString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Vừa xong'}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{log.summary}</p>
                    <div className="text-xs text-slate-400">
                      {MODULE_LABELS[log.module]} · {ACTION_LABELS[log.action]}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
