import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  KeyRound,
  Landmark,
  ListTodo,
  LogIn,
  Menu,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { WorkspaceProvider, useWorkspace } from './contexts/WorkspaceContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { CompanyExportDrawer } from './components/CompanyExportDrawer';
import { DashboardView } from './pages/DashboardView';
import { CompaniesView } from './pages/CompaniesView';
import { TaxFilingView } from './pages/TaxFilingView';
import { BankTrackingView } from './pages/BankTrackingView';
import { PortalsView } from './pages/PortalsView';
import { DataEntryView } from './pages/DataEntryView';
import { DailyTasksView } from './pages/DailyTasksView';
import { ActivityLogView } from './pages/ActivityLogView';
import { StaffRbacView } from './pages/StaffRbacView';
import { PostgresGuideView } from './pages/PostgresGuideView';
import { AgencyContactsView } from './pages/AgencyContactsView';
import { Company, EntityType, NavSection } from './types/models';

const SECTION_META: Record<NavSection, { title: string; subtitle: string; scoped?: boolean }> = {
  dashboard: {
    title: 'Bảng điều khiển tổng hợp',
    subtitle: 'Theo dõi tổng quan doanh nghiệp, hộ kinh doanh, hạn kê khai tháng, ngân hàng và công việc',
  },
  companies: {
    title: 'Danh sách đơn vị',
    subtitle: 'Danh sách nguồn dùng chung cho 5 nghiệp vụ kế toán và trích xuất hồ sơ 360°',
    scoped: true,
  },
  tax: {
    title: '1. Quản lý Kê khai Thuế',
    subtitle: 'Theo dõi kê khai tháng, quý, năm — tích chọn tiến độ từng loại tờ khai',
    scoped: true,
  },
  banks: {
    title: '2. Theo dõi Ngân hàng, Hồ sơ vay & Công nợ',
    subtitle: 'Kiểm soát số lượng ngân hàng, tháng khách gửi sao kê, tháng đã nhập PM và khoản vay',
    scoped: true,
  },
  portals: {
    title: '3. Quản lý Các trang truy cập',
    subtitle: 'Nhấn trực tiếp vào từng link để xem tài khoản/mật khẩu, mở nhanh và tự động điền',
    scoped: true,
  },
  'data-entry': {
    title: '4. Quản lý Nhập liệu',
    subtitle: 'Theo dõi tiến độ nhập liệu hóa đơn đầu vào (CM, KM, MTT) và đầu ra theo từng tháng',
    scoped: true,
  },
  tasks: {
    title: '5. Công việc Hằng ngày',
    subtitle: 'Phân công công việc theo đơn vị & nhân viên, đính kèm ảnh chụp và theo dõi hạn xử lý',
    scoped: true,
  },
  contacts: {
    title: 'Danh bạ Cán bộ quản lý tập trung',
    subtitle: 'Tra cứu thông tin liên hệ, số điện thoại, Zalo của toàn bộ Cán bộ Thuế, BHXH, Ngân hàng và Hỗ trợ HĐĐT',
  },
  logs: {
    title: 'Nhật ký lưu trữ',
    subtitle: 'Lịch sử thao tác toàn hệ thống theo thời gian thực',
  },
  staff: {
    title: 'Nhân sự & Phân quyền tài khoản',
    subtitle: 'Cấp tài khoản nhân viên và thiết lập quyền theo cấp bậc',
  },
  postgres: {
    title: 'Cổng kết nối Excel, Phần mềm nội bộ & Dữ liệu',
    subtitle: 'Nhập liệu Excel 2 chế độ (Cập nhật thông minh / Nhập mới), API kết nối phần mềm nội bộ, Webhook & PostgreSQL',
  },
};

const LoginScreen: React.FC = () => {
  const {
    login,
    initAdminAccount,
    resetAdminAccount,
    authError,
    clearAuthError,
    adminExists,
  } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // First-run admin creation modal/tab
  const [showInitModal, setShowInitModal] = useState(false);
  const [initUsername, setInitUsername] = useState('admin');
  const [initDisplayName, setInitDisplayName] = useState('Quản trị viên');
  const [initShortName, setInitShortName] = useState('ADMIN');
  const [initPassword, setInitPassword] = useState('admin123');

  // Reset admin command modal/drawer
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetNewPassword, setResetNewPassword] = useState('admin123');
  const [resetStatus, setResetStatus] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) return;
    setSubmitting(true);
    try {
      await login(username, password);
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const ok = await initAdminAccount({
        username: initUsername,
        passwordPlain: initPassword,
        displayName: initDisplayName,
        shortName: initShortName,
      });
      if (ok) {
        setShowInitModal(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunResetCommand = async () => {
    setSubmitting(true);
    setResetStatus(null);
    try {
      const res = await resetAdminAccount(resetNewPassword);
      if (res.success) {
        setResetStatus(res.message);
        setUsername(res.username || 'admin');
        setPassword(resetNewPassword);
      } else {
        setResetStatus(res.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <div className="lg:w-1/2 bg-slate-900 text-white p-8 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="font-display text-2xl font-bold tracking-tight">AccWork</div>
          <p className="text-slate-400 text-sm mt-1">
            Hệ thống tổng hợp quản lý công việc kế toán & doanh nghiệp
          </p>
        </div>

        <div className="my-12 space-y-6 max-w-lg">
          <h1 className="font-display text-3xl lg:text-4xl font-bold leading-tight tracking-tight [text-wrap:balance]">
            Tập trung toàn bộ quy trình kế toán Doanh nghiệp & Hộ kinh doanh trên một không gian làm việc
          </h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs text-slate-300">
            <div className="flex items-start gap-2.5">
              <Building2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Tách riêng phân hệ Hộ kinh doanh & Doanh nghiệp, nhập hàng loạt Excel</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ClipboardCheck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Kê khai thuế tháng/quý/năm, cảnh báo công ty khai tháng</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Landmark className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Theo dõi sao kê ngân hàng, hồ sơ vay & đối chiếu công nợ</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Globe className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Link truy cập nhanh Thuế, MISA, Viettel, VNPT & công cụ tự động điền</span>
            </div>
            <div className="flex items-start gap-2.5">
              <FileSpreadsheet className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Theo dõi tiến độ nhập liệu hóa đơn theo từng tháng</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ListTodo className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Giao việc hằng ngày dán ảnh chụp màn hình & phân quyền 4 cấp</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500">
          Quản lý tài khoản nội bộ trực tiếp trên dự án · Tự do đổi mật khẩu & lệnh Reset khẩn cấp
        </div>
      </div>

      <div className="lg:w-1/2 flex items-center justify-center p-8 lg:p-16">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-8 space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Trình quản lý tài khoản nội bộ</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Đăng nhập hệ thống
            </h2>
            <p className="text-sm text-slate-600">
              Nhập tên đăng nhập và mật khẩu được Quản trị viên cấp để vào làm việc.
            </p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span>{authError}</span>
              </div>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-rose-500 hover:text-rose-700 text-xs font-bold"
              >
                ×
              </button>
            </div>
          )}

          {adminExists === false && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Chưa có tài khoản Quản trị viên hệ thống</span>
              </div>
              <p className="text-xs text-amber-700 leading-relaxed">
                Khởi động lần đầu: Vui lòng khởi tạo tài khoản Quản trị viên để bắt đầu cấp quyền cho nhân viên.
              </p>
              <button
                type="button"
                onClick={() => setShowInitModal(true)}
                className="w-full py-2 px-3 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors cursor-pointer"
              >
                Khởi tạo Quản trị viên ban đầu ngay
              </button>
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên đăng nhập
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ví dụ: admin, hoang.ketoan"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors"
                autoComplete="username"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Mật khẩu
                </label>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors pr-10"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl transition-colors cursor-pointer shadow-sm"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Đang xác thực...
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  Đăng nhập
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <button
              type="button"
              onClick={() => setShowResetModal(true)}
              className="text-blue-600 hover:text-blue-800 font-medium hover:underline flex items-center gap-1 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Lệnh Reset tài khoản Quản trị viên
            </button>
            {adminExists === false && (
              <button
                type="button"
                onClick={() => setShowInitModal(true)}
                className="text-slate-600 hover:text-slate-900 font-medium hover:underline cursor-pointer"
              >
                Khởi tạo Admin
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modal: Khởi tạo Quản trị viên */}
      {showInitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-gradient-to-r from-blue-700 to-indigo-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-blue-200" />
                <h3 className="font-bold text-base">Khởi tạo Quản trị viên ban đầu</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInitModal(false)}
                className="text-white/80 hover:text-white p-1 rounded-lg"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleInitAdminSubmit} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Tài khoản này sẽ có toàn quyền cao nhất (ADMIN). Sau khi khởi tạo, bạn có thể cấp thêm tài khoản cho nhân viên cấp dưới và phân quyền tương ứng.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên đăng nhập quản trị <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={initUsername}
                  onChange={(e) => setInitUsername(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên Quản trị viên <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={initDisplayName}
                  onChange={(e) => setInitDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên viết tắt (hiển thị trên các cột phân công)
                </label>
                <input
                  type="text"
                  value={initShortName}
                  onChange={(e) => setInitShortName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  placeholder="ADMIN"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mật khẩu Quản trị viên <span className="text-rose-500">*</span> (tối thiểu 6 ký tự)
                </label>
                <input
                  type="text"
                  value={initPassword}
                  onChange={(e) => setInitPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-mono"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowInitModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl"
                >
                  {submitting ? 'Đang khởi tạo...' : 'Khởi tạo & Đăng nhập ngay'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Lệnh Reset Admin */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-gradient-to-r from-rose-700 to-amber-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-amber-200" />
                <h3 className="font-bold text-base">Lệnh Reset mật khẩu Quản trị viên</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowResetModal(false);
                  setResetStatus(null);
                }}
                className="text-white/80 hover:text-white p-1 rounded-lg"
              >
                ×
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
                <p>
                  Theo yêu cầu: Khi cần thiết phải reset Quản trị viên, bạn chỉ cần dùng lệnh reset này để khôi phục quyền truy cập ngay lập tức mà không lo bị khóa.
                </p>
                <div className="p-2.5 bg-slate-100 rounded-lg font-mono text-[11px] text-slate-700">
                  Lệnh Console JavaScript: <br />
                  <span className="text-blue-600 font-bold">window.__resetAdminAccount(&apos;{resetNewPassword}&apos;)</span>
                </div>
              </div>

              {resetStatus && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{resetStatus}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mật khẩu mới muốn đặt cho Quản trị viên
                </label>
                <input
                  type="text"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/30 font-mono"
                  placeholder="admin123"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(false);
                    setResetStatus(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleRunResetCommand}
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-xl flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${submitting ? 'animate-spin' : ''}`} />
                  {submitting ? 'Đang thực thi lệnh...' : 'Thực hiện Reset Admin'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const WorkspaceShell: React.FC = () => {
  const { currentAccount, canAdd } = useAuth();
  const { loading, companies, dailyTasks, agencyContacts, toastMessage } = useWorkspace();

  const [section, setSection] = useState<NavSection>('dashboard');
  const [entityScope, setEntityScope] = useState<EntityType>('DOANH_NGHIEP');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectedCompany, setInspectedCompany] = useState<Company | null>(null);
  const [createTaskSignal, setCreateTaskSignal] = useState(0);

  const today = new Date().toISOString().slice(0, 10);

  const { hkdCount, dnCount, myPendingByScope, overdueCount } = useMemo(() => {
    const compTypeMap = new Map(companies.map((c) => [c.id, c.entityType]));
    const hkd = companies.filter((c) => c.entityType === 'HO_KINH_DOANH').length;
    const dn = companies.filter((c) => c.entityType === 'DOANH_NGHIEP').length;
    let myHkd = 0;
    let myDn = 0;
    let overdue = 0;
    dailyTasks.forEach((t) => {
      if (t.status === 'DA_HOAN_THANH') return;
      const isMine =
        Boolean(currentAccount?.id && t.assignedToUid === currentAccount.id) ||
        Boolean(currentAccount?.shortName && t.assignedToName.includes(currentAccount.shortName));
      if (isMine) {
        if (compTypeMap.get(t.companyId) === 'HO_KINH_DOANH') myHkd += 1;
        else myDn += 1;
      }
      if (t.dueDate && t.dueDate < today) overdue += 1;
    });
    return {
      hkdCount: hkd,
      dnCount: dn,
      myPendingByScope: { hkd: myHkd, dn: myDn },
      overdueCount: overdue,
    };
  }, [companies, dailyTasks, currentAccount, today]);

  const handleSelectNav = (nextSection: NavSection, nextScope?: EntityType) => {
    if (nextScope) setEntityScope(nextScope);
    setSection(nextSection);
  };

  const meta = SECTION_META[section];
  const scopeLabel = entityScope === 'HO_KINH_DOANH' ? 'Hộ kinh doanh' : 'Doanh nghiệp';
  const pageTitle =
    section === 'companies'
      ? `Danh sách ${scopeLabel}`
      : meta.scoped
      ? `${meta.title} — ${scopeLabel}`
      : meta.title;

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden">
      <Sidebar
        active={section}
        entityScope={entityScope}
        onSelect={handleSelectNav}
        hkdCount={hkdCount}
        dnCount={dnCount}
        contactsCount={agencyContacts.length}
        myPendingByScope={myPendingByScope}
        overdueCount={overdueCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-slate-200 bg-white px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900 truncate">
                {pageTitle}
              </h1>
              <p className="text-sm text-slate-500 truncate hidden sm:block">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {meta.scoped && (
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setEntityScope('DOANH_NGHIEP')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    entityScope === 'DOANH_NGHIEP'
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Doanh nghiệp ({dnCount})
                </button>
                <button
                  type="button"
                  onClick={() => setEntityScope('HO_KINH_DOANH')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    entityScope === 'HO_KINH_DOANH'
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hộ kinh doanh ({hkdCount})
                </button>
              </div>
            )}

            {section === 'tasks' && canAdd && (
              <button
                type="button"
                onClick={() => setCreateTaskSignal((s) => s + 1)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Giao việc mới</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg text-xs flex items-center justify-between">
              <span>Đang đồng bộ dữ liệu trực tuyến với cơ sở dữ liệu...</span>
            </div>
          )}

          {section === 'dashboard' && (
            <DashboardView
              onNavigate={handleSelectNav}
              onInspectCompany={(c) => setInspectedCompany(c)}
            />
          )}

          {section === 'companies' && (
            <CompaniesView
              entityScope={entityScope}
              onInspectCompany={(c) => setInspectedCompany(c)}
            />
          )}

          {section === 'tax' && (
            <TaxFilingView
              entityScope={entityScope}
              onInspectCompany={(c) => setInspectedCompany(c)}
            />
          )}

          {section === 'banks' && (
            <BankTrackingView
              entityScope={entityScope}
              onInspectCompany={(c) => setInspectedCompany(c)}
            />
          )}

          {section === 'portals' && (
            <PortalsView
              entityScope={entityScope}
              onInspectCompany={(c) => setInspectedCompany(c)}
            />
          )}

          {section === 'data-entry' && (
            <DataEntryView
              entityScope={entityScope}
              onInspectCompany={(c) => setInspectedCompany(c)}
            />
          )}

          {section === 'tasks' && (
            <DailyTasksView
              entityScope={entityScope}
              openCreateSignal={createTaskSignal}
              onInspectCompany={(c) => setInspectedCompany(c)}
            />
          )}

          {section === 'contacts' && (
            <AgencyContactsView onInspectCompany={(c) => setInspectedCompany(c)} />
          )}

          {section === 'logs' && <ActivityLogView />}

          {section === 'staff' && <StaffRbacView />}

          {section === 'postgres' && <PostgresGuideView />}
        </main>
      </div>

      {/* 360 Company Dossier Drawer */}
      <CompanyExportDrawer
        company={inspectedCompany}
        onClose={() => setInspectedCompany(null)}
      />

      {/* Global Toast */}
      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-white text-sm px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};

const AppRoot: React.FC = () => {
  const { currentAccount, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-6 h-6 text-blue-600 animate-spin" />
          <div className="text-sm font-medium text-slate-600">Đang khởi tạo hệ thống AccWork...</div>
        </div>
      </div>
    );
  }

  if (!currentAccount) {
    return <LoginScreen />;
  }

  return (
    <WorkspaceProvider>
      <WorkspaceShell />
    </WorkspaceProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRoot />
      </AuthProvider>
    </ErrorBoundary>
  );
}
