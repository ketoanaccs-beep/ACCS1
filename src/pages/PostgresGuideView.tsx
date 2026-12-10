import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileCode2,
  FileSpreadsheet,
  FolderGit2,
  KeyRound,
  Landmark,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Send,
  Server,
  Share2,
  Terminal,
  Trash2,
  UploadCloud,
  Webhook,
  Zap,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { api } from '../services/api';
import { IntegrationApiKey, IntegrationWebhook } from '../types/models';
import { downloadTextFile } from '../utils/portalAutofill';
import {
  generateLivePostgresSeedSql,
  POSTGRES_SAMPLE_SEED_SQL,
  POSTGRES_SCHEMA_SQL,
} from '../utils/postgresExport';
import { BulkImportCompaniesModal } from '../components/BulkImportCompaniesModal';
import { BulkImportBanksModal } from '../components/BulkImportBanksModal';

interface TableDoc {
  table: string;
  title: string;
  purpose: string;
  keyColumns: string;
}

const SCHEMA_TABLES: TableDoc[] = [
  {
    table: 'accounts',
    title: 'Tài khoản & Phân quyền nội bộ',
    purpose: 'Lưu trữ tài khoản admin, tài khoản nhân viên, mật khẩu băm SHA-256 kèm salt và phân quyền 4 cấp.',
    keyColumns: 'id, workspace_id, username, display_name, role, password_hash, salt, is_system_admin',
  },
  {
    table: 'companies',
    title: 'Bảng gốc Công ty & Hộ kinh doanh',
    purpose: 'Nguồn dữ liệu trung tâm, liên kết khóa ngoại (company_id) tới toàn bộ 5 phân hệ kế toán.',
    keyColumns: 'id, internal_code, name, tax_code, entity_type, filing_frequency, status, pause_from, pause_to',
  },
  {
    table: 'tax_types & tax_type_companies',
    title: 'Loại tờ khai & Bảng chọn đơn vị áp dụng',
    purpose: 'Định nghĩa GTGT, TNCN, Tài nguyên, TTĐB và quan hệ công ty nào phải nộp theo tháng/quý/năm.',
    keyColumns: 'id, code, name, default_period_type, apply_to_all + (tax_type_id, company_id)',
  },
  {
    table: 'tax_filings',
    title: '1. Kê khai Thuế (Tháng / Quý / Năm)',
    purpose: 'Lưu 4 trạng thái tích chọn, người phụ trách, người thực hiện và hạn nộp.',
    keyColumns: 'company_id, tax_type_id, year, period_key, has_bang_ke, has_to_khai, submitted_pending, accepted',
  },
  {
    table: 'bank_accounts & loan_accounts',
    title: '2. Theo dõi Ngân hàng, Sao kê & Khoản vay',
    purpose: 'Mỗi ngân hàng/khoản vay theo dõi 2 dòng: tháng khách gửi chứng từ & tháng đã nhập phần mềm.',
    keyColumns: 'company_id, bank_name, account_number, year, client_sent_months[], entered_months[]',
  },
  {
    table: 'portal_credentials & portal_presets',
    title: '3. Trang truy cập & Kho nhà cung cấp dùng chung',
    purpose: 'Lưu URL đăng nhập, tên TK, mật khẩu, PIN CKS và danh mục NCC dùng chung.',
    keyColumns: 'company_id, category, portal_name, url, username, password, pin_code',
  },
  {
    table: 'data_entries',
    title: '4. Quản lý Nhập liệu Hóa đơn',
    purpose: 'Lưu tiến độ nhập liệu T1–T12 kèm nhiều nhân viên cùng thực hiện trong từng tháng.',
    keyColumns: 'company_id, year, software_mode, assigned_staff_name, last_completed_month, months (JSONB)',
  },
  {
    table: 'daily_tasks & task_attachments',
    title: '5. Công việc hằng ngày & Ảnh chụp đính kèm',
    purpose: 'Quản lý giao việc theo ngày/hạn xử lý, người phụ trách, người cùng thực hiện và ảnh chụp.',
    keyColumns: 'company_id, request_date, due_date, title, status, priority, assigned_to_staff_id',
  },
  {
    table: 'agency_contacts',
    title: 'Danh bạ Cán bộ quản lý tập trung',
    purpose: 'Lưu SĐT, tên Zalo và ảnh chụp Zalo cán bộ Thuế, BHXH, hỗ trợ HĐĐT, Ngân hàng.',
    keyColumns: 'company_id, department, full_name, phone, zalo_name, zalo_image_data_url',
  },
  {
    table: 'activity_logs',
    title: 'Nhật ký lưu trữ hệ thống',
    purpose: 'Ghi nhận lịch sử Thêm / Sửa / Xóa / Trích xuất. Hỗ trợ dọn dẹp log cũ.',
    keyColumns: 'actor_name, module, action, company_id, summary, created_at',
  },
];

export const PostgresGuideView: React.FC = () => {
  const {
    staff,
    companies,
    taxTypes,
    taxFilings,
    bankAccounts,
    portalCredentials,
    dataEntries,
    dailyTasks,
    agencyContacts,
    recordLog,
    showToast,
    refreshAllData,
  } = useWorkspace();

  const [mainSection, setMainSection] = useState<'excel' | 'integration' | 'postgres'>('excel');
  const [pgSubTab, setPgSubTab] = useState<'status' | 'schema' | 'live-sql' | 'sample'>('status');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Excel Modals
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelScope, setExcelScope] = useState<'DOANH_NGHIEP' | 'HO_KINH_DOANH'>('DOANH_NGHIEP');
  const [bankExcelModalOpen, setBankExcelModalOpen] = useState(false);

  // Integration API & Webhooks State
  const [intKeys, setIntKeys] = useState<IntegrationApiKey[]>([]);
  const [intWebhooks, setIntWebhooks] = useState<IntegrationWebhook[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<any[]>([]);
  const [loadingInt, setLoadingInt] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newHookName, setNewHookName] = useState('');
  const [newHookUrl, setNewHookUrl] = useState('');
  const [newHookSecret, setNewHookSecret] = useState('');
  const [testEndpoint, setTestEndpoint] = useState<'/api/v1/integration/ping' | '/api/v1/integration/companies' | '/api/v1/integration/tax-filings' | '/api/v1/integration/bank-accounts' | '/api/v1/integration/export'>('/api/v1/integration/ping');
  const [selectedTestKey, setSelectedTestKey] = useState('');
  const [testResponse, setTestResponse] = useState<string>('');
  const [testingApi, setTestingApi] = useState(false);

  // PostgreSQL Health State
  const [dbHealth, setDbHealth] = useState<{
    loading: boolean;
    connected: boolean;
    postgresConnected?: boolean;
    mode?: string;
    version?: string;
    database: string;
    host: string;
    error?: string;
    postgresError?: string;
    tableCounts: Record<string, number>;
  }>({
    loading: true,
    connected: false,
    database: 'accwork_db',
    host: 'localhost',
    tableCounts: {},
  });

  const [sqlReadiness, setSqlReadiness] = useState<{
    sqlEngine: string;
    driverInstalled: boolean;
    envDatabaseConfigured: boolean;
    postgresConnected: boolean;
    serverVersion?: string | null;
    error?: string | null;
    files: {
      envFile: boolean;
      envExample: boolean;
      dockerCompose: boolean;
      schemaSql: boolean;
      seedSql: boolean;
      guideMd: boolean;
      excelTemplatesReady: boolean;
    };
  } | null>(null);

  const [migrationRunning, setMigrationRunning] = useState(false);
  const [purgeRunning, setPurgeRunning] = useState(false);
  const [syncRunning, setSyncRunning] = useState(false);

  const fetchIntegration = async () => {
    setLoadingInt(true);
    try {
      const cfg = await api.getIntegrationConfig();
      setIntKeys(cfg.keys || []);
      setIntWebhooks(cfg.webhooks || []);
      setWebhookLogs(cfg.webhookLogs || []);
      if (!selectedTestKey && cfg.keys?.length > 0) {
        setSelectedTestKey(cfg.keys[0].apiKey);
      }
    } catch {
      // ignore
    } finally {
      setLoadingInt(false);
    }
  };

  const fetchHealth = async () => {
    setDbHealth((prev) => ({ ...prev, loading: true }));
    try {
      const [res, readiness] = await Promise.all([
        api.checkHealth(),
        api.getSqlReadiness().catch(() => null),
      ]);
      setDbHealth({
        loading: false,
        connected: res.connected,
        postgresConnected: res.postgresConnected,
        mode: res.mode,
        version: res.version,
        database: res.database || 'accwork_db',
        host: res.host || 'localhost',
        error: res.error,
        postgresError: res.postgresError,
        tableCounts: res.tableCounts || {},
      });
      if (readiness) setSqlReadiness(readiness);
    } catch (err: any) {
      setDbHealth((prev) => ({
        ...prev,
        loading: false,
        connected: false,
        error: err.message,
      }));
    }
  };

  useEffect(() => {
    fetchHealth();
    fetchIntegration();
  }, []);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    const res = await api.createIntegrationKey(newKeyName.trim(), [
      'companies:read',
      'companies:write',
      'tax:read',
      'banks:read',
      'contacts:read',
    ]);
    setNewKeyName('');
    setSelectedTestKey(res.key.apiKey);
    showToast(`Đã tạo API Key "${res.key.name}"`);
    await fetchIntegration();
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHookUrl.trim()) return;
    await api.createIntegrationWebhook({
      name: newHookName.trim() || 'Phần mềm nội bộ',
      targetUrl: newHookUrl.trim(),
      secret: newHookSecret.trim() || undefined,
      events: ['*'],
    });
    setNewHookName('');
    setNewHookUrl('');
    setNewHookSecret('');
    showToast('Đã thêm Webhook kết nối');
    await fetchIntegration();
  };

  const handleRunApiTest = async () => {
    if (!selectedTestKey) {
      showToast('Chưa có API Key để kiểm thử.');
      return;
    }
    setTestingApi(true);
    try {
      const resp = await fetch(testEndpoint, {
        headers: {
          'x-api-key': selectedTestKey,
        },
      });
      const json = await resp.json();
      setTestResponse(JSON.stringify(json, null, 2));
    } catch (err: any) {
      setTestResponse(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setTestingApi(false);
    }
  };

  const handleExportMasterExcel = () => {
    const wb = XLSX.utils.book_new();
    const compRows = companies.map((c) => ({
      STT: c.orderIndex,
      Ma_Cong_Ty: c.internalCode,
      Ten_Cong_Ty: c.name,
      Ma_So_Thue: c.taxCode,
      Loai_Hinh: c.entityType === 'HO_KINH_DOANH' ? 'HKD' : 'DN',
      Nganh_Nghe: c.businessType,
      Ky_Ke_Khai: c.filingFrequency === 'THANG' ? 'Tháng' : 'Quý',
      NV_Phu_Trach: c.assignedStaffName,
      Trang_Thai: c.status,
      Tam_Dung_Tu: c.pauseFrom || '',
      Tam_Dung_Den: c.pauseTo || '',
      Ghi_Chu: c.notes,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(compRows), 'Danh_Sach_Cong_Ty');

    const bankRows = bankAccounts.map((b) => {
      const comp = companies.find((c) => c.id === b.companyId);
      return {
        Ma_Cong_Ty: comp?.internalCode || '',
        Ten_Cong_Ty: comp?.name || '',
        Ten_Ngan_Hang: b.bankName,
        So_Tai_Khoan: b.accountNumber,
        Nam: b.year,
        Khach_Gui_Sao_Ke: b.clientSentMonths.join(', '),
        Da_Nhap_Phan_Mem: b.enteredMonths.join(', '),
        Ghi_Chu_TK: b.note,
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bankRows), 'Ngan_Hang');

    XLSX.writeFile(wb, `AccWork_DuLieu_TongHop_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Đã xuất toàn bộ dữ liệu ra file Excel');
  };

  const handleRunMigration = async () => {
    setMigrationRunning(true);
    try {
      const res = await api.runMigration();
      showToast(res.message);
      await fetchHealth();
    } catch (err: any) {
      showToast(`Lỗi: ${err.message}`);
    } finally {
      setMigrationRunning(false);
    }
  };

  const handlePurgeLogs = async () => {
    setPurgeRunning(true);
    try {
      const res = await api.purgeOldLogs(3);
      showToast(res.message);
      await fetchHealth();
    } catch (err: any) {
      showToast(`Lỗi dọn dẹp log: ${err.message}`);
    } finally {
      setPurgeRunning(false);
    }
  };

  const handleSyncAllToPostgres = async () => {
    setSyncRunning(true);
    try {
      const res = await api.syncBatch({
        importMode: 'MERGE',
        companies,
        taxTypes,
        taxFilings,
        bankAccounts,
        portalCredentials,
        dataEntries,
        dailyTasks,
        agencyContacts,
      });
      if (res.success) {
        showToast('Đã đồng bộ toàn bộ dữ liệu an toàn!');
        await recordLog('HE_THONG', 'THEM', 'Đồng bộ toàn bộ dữ liệu hệ thống');
        await fetchHealth();
        await refreshAllData();
      } else {
        showToast(`Lỗi đồng bộ: ${res.message}`);
      }
    } catch (err: any) {
      showToast(`Lỗi đồng bộ: ${err.message}`);
    } finally {
      setSyncRunning(false);
    }
  };

  const liveSql = useMemo(
    () =>
      generateLivePostgresSeedSql({
        staff,
        companies,
        taxTypes,
        taxFilings,
        bankAccounts,
        portalCredentials,
        dataEntries,
        dailyTasks,
        agencyContacts,
      }),
    [
      staff,
      companies,
      taxTypes,
      taxFilings,
      bankAccounts,
      portalCredentials,
      dataEntries,
      dailyTasks,
      agencyContacts,
    ]
  );

  const copyText = async (text: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
      showToast(`Đã sao chép ${label}`);
    } catch {
      showToast('Trình duyệt không cho phép tự sao chép');
    }
  };

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  return (
    <div className="space-y-5">
      {/* Top Gateway Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 bg-slate-100 border border-slate-200 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setMainSection('excel')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-lg transition-colors cursor-pointer ${
              mainSection === 'excel'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            1. Cổng Nhập Excel (2 Chế Độ)
          </button>
          <button
            type="button"
            onClick={() => setMainSection('integration')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-lg transition-colors cursor-pointer ${
              mainSection === 'integration'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Share2 className="w-4 h-4" />
            2. Cổng Kết Nối Phần Mềm Nội Bộ (API &amp; Webhook)
          </button>
          <button
            type="button"
            onClick={() => setMainSection('postgres')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-lg transition-colors cursor-pointer ${
              mainSection === 'postgres'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Database className="w-4 h-4" />
            3. Lưu Trữ &amp; PostgreSQL
          </button>
        </div>

        <button
          type="button"
          onClick={handleExportMasterExcel}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Xuất toàn bộ Excel (.xlsx)
        </button>
      </div>

      {/* SECTION 1: EXCEL IMPORT GATEWAY */}
      {mainSection === 'excel' && (
        <div className="space-y-5">
          {/* Direct Sample Templates Download Box */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-base font-bold text-emerald-950">
                <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                Tải File Mẫu Excel (.xlsx) Chuẩn
              </div>
              <span className="text-xs font-semibold text-emerald-800 bg-white px-2.5 py-1 rounded-md border border-emerald-200">
                Thư mục: public/templates/*.xlsx
              </span>
            </div>
            <p className="text-sm text-emerald-900">
              Tải ngay 3 tệp Excel mẫu có sẵn dữ liệu minh họa + sheet hướng dẫn điền cột, sau đó bấm chọn phân hệ bên dưới để nạp vào hệ thống:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <a
                href="/templates/Mau_Nhap_Cong_Ty_Va_5_The.xlsx"
                download="Mau_Nhap_Cong_Ty_Va_5_The.xlsx"
                className="inline-flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-bold text-blue-900 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg shadow-2xs"
              >
                <span className="truncate">1. Mẫu Doanh nghiệp (5 thẻ)</span>
                <Download className="w-4 h-4 text-blue-700 shrink-0" />
              </a>
              <a
                href="/templates/Mau_Nhap_Ho_Kinh_Doanh_Va_5_The.xlsx"
                download="Mau_Nhap_Ho_Kinh_Doanh_Va_5_The.xlsx"
                className="inline-flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-bold text-emerald-900 bg-white hover:bg-emerald-50 border border-emerald-200 rounded-lg shadow-2xs"
              >
                <span className="truncate">2. Mẫu Hộ kinh doanh (5 thẻ)</span>
                <Download className="w-4 h-4 text-emerald-700 shrink-0" />
              </a>
              <a
                href="/templates/Mau_Nhap_Ngan_Hang_Nhieu_TK.xlsx"
                download="Mau_Nhap_Ngan_Hang_Nhieu_TK.xlsx"
                className="inline-flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-bold text-indigo-900 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg shadow-2xs"
              >
                <span className="truncate">3. Mẫu Ngân hàng nhiều TK</span>
                <Download className="w-4 h-4 text-indigo-700 shrink-0" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-blue-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-base font-bold text-blue-900">
                <RefreshCw className="w-5 h-5 text-blue-700" />
                Chế độ 1: Cập nhật thông minh (Merge)
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                Hệ thống tự so khớp theo <strong>Mã công ty</strong> hoặc <strong>Mã số thuế</strong>. Chỉ cập nhật những thông tin mới hoặc khác biệt từ file Excel mới tải lên, bổ sung tài khoản ngân hàng/kỳ kê khai còn thiếu và giữ nguyên các dữ liệu cũ không thay đổi.
              </p>
            </div>

            <div className="bg-white border border-rose-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-base font-bold text-rose-900">
                <Trash2 className="w-5 h-5 text-rose-700" />
                Chế độ 2: Nhập mới hoàn toàn (Replace)
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                Xóa bỏ toàn bộ dữ liệu cũ của phân hệ được chọn (hoặc cả hệ thống) rồi nạp lại từ đầu bằng tệp Excel mới. Có bước xác nhận trước khi ghi đè để tránh thao tác nhầm.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              Chọn phân hệ cần mở Cổng nhập liệu Excel:
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => {
                  setExcelScope('DOANH_NGHIEP');
                  setExcelModalOpen(true);
                }}
                className="p-5 text-left border border-slate-200 hover:border-blue-500 rounded-xl bg-slate-50/60 hover:bg-blue-50/40 transition-colors space-y-2 cursor-pointer"
              >
                <div className="inline-flex items-center gap-2 font-bold text-base text-blue-800">
                  <FileSpreadsheet className="w-5 h-5" />
                  Nhập Excel Doanh nghiệp
                </div>
                <p className="text-sm text-slate-600">
                  Nhập danh sách công ty &amp; tự động phân bổ về 5 thẻ (Kê khai, Ngân hàng, Trang truy cập, Nhập liệu, Công việc, Cán bộ).
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setExcelScope('HO_KINH_DOANH');
                  setExcelModalOpen(true);
                }}
                className="p-5 text-left border border-slate-200 hover:border-emerald-500 rounded-xl bg-slate-50/60 hover:bg-emerald-50/40 transition-colors space-y-2 cursor-pointer"
              >
                <div className="inline-flex items-center gap-2 font-bold text-base text-emerald-800">
                  <FileSpreadsheet className="w-5 h-5" />
                  Nhập Excel Hộ kinh doanh
                </div>
                <p className="text-sm text-slate-600">
                  Nhập danh sách Hộ kinh doanh &amp; tự động phân bổ 5 thẻ nghiệp vụ. Hỗ trợ cả file mẫu và file xuất ra từ hệ thống.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setBankExcelModalOpen(true)}
                className="p-5 text-left border border-slate-200 hover:border-indigo-500 rounded-xl bg-slate-50/60 hover:bg-indigo-50/40 transition-colors space-y-2 cursor-pointer"
              >
                <div className="inline-flex items-center gap-2 font-bold text-base text-indigo-800">
                  <Landmark className="w-5 h-5" />
                  Nhập Excel Ngân hàng nhiều TK
                </div>
                <p className="text-sm text-slate-600">
                  Chuyên dụng cho nhiều số tài khoản ngân hàng trên 1 công ty, tháng khách gửi sao kê và tháng đã nhập phần mềm.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: INTERNAL SOFTWARE INTEGRATION GATEWAY */}
      {mainSection === 'integration' && (
        <div className="space-y-5">
          {/* API Keys & Live Tester */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* API Keys */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-base text-slate-900">
                  <KeyRound className="w-5 h-5 text-blue-700" />
                  API Keys kết nối phần mềm nội bộ ({intKeys.length})
                </div>
                <button
                  type="button"
                  onClick={fetchIntegration}
                  className="p-1.5 text-slate-500 hover:text-blue-700 rounded-lg cursor-pointer"
                  title="Làm mới"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingInt ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <form onSubmit={handleCreateKey} className="flex gap-2">
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Tên phần mềm kết nối (VD: ERP Nội Bộ, MISA Bridge, HRM)..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-4 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Tạo Key
                </button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {intKeys.map((k) => (
                  <div
                    key={k.id}
                    className="p-3 border border-slate-200 rounded-lg bg-slate-50/70 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900">{k.name}</div>
                      <div className="font-mono text-xs text-blue-700 truncate">{k.apiKey}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Dùng lần cuối: {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString('vi-VN') : 'Chưa gọi API'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyText(k.apiKey, k.id, 'API Key')}
                        className="p-1.5 text-slate-600 hover:text-blue-700 bg-white border border-slate-200 rounded-md cursor-pointer"
                        title="Sao chép API Key"
                      >
                        {copiedId === k.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteIntegrationKey(k.id);
                          showToast('Đã xóa API Key');
                          fetchIntegration();
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 bg-white border border-slate-200 rounded-md cursor-pointer"
                        title="Thu hồi API Key"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live API Endpoint Tester */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 font-bold text-base text-slate-900">
                <Play className="w-5 h-5 text-emerald-700" />
                Kiểm thử cổng REST API trực tiếp
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={testEndpoint}
                  onChange={(e) => setTestEndpoint(e.target.value as any)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="/api/v1/integration/ping">GET /v1/integration/ping</option>
                  <option value="/api/v1/integration/companies">GET /v1/integration/companies</option>
                  <option value="/api/v1/integration/tax-filings">GET /v1/integration/tax-filings</option>
                  <option value="/api/v1/integration/bank-accounts">GET /v1/integration/bank-accounts</option>
                  <option value="/api/v1/integration/export">GET /v1/integration/export</option>
                </select>
                <div className="flex gap-2">
                  <select
                    value={selectedTestKey}
                    onChange={(e) => setSelectedTestKey(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {intKeys.map((k) => (
                      <option key={k.id} value={k.apiKey}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleRunApiTest}
                    disabled={testingApi}
                    className="px-4 py-2 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer shrink-0"
                  >
                    {testingApi ? 'Đang gọi...' : 'Chạy thử'}
                  </button>
                </div>
              </div>

              <pre className="bg-slate-900 text-emerald-300 p-3.5 rounded-xl font-mono text-xs overflow-auto max-h-56">
                {testResponse || `// Nhấn "Chạy thử" để kiểm tra kết nối tới ${testEndpoint}\n// Header: x-api-key: ${selectedTestKey || '<API_KEY>'}`}
              </pre>
            </div>
          </div>

          {/* Webhooks & Documentation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2 font-bold text-base text-slate-900">
                <Webhook className="w-5 h-5 text-indigo-700" />
                Webhook đẩy sự kiện sang phần mềm khác ({intWebhooks.length})
              </div>

              <form onSubmit={handleCreateWebhook} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newHookName}
                    onChange={(e) => setNewHookName(e.target.value)}
                    placeholder="Tên hệ thống nhận (VD: ERP Nội bộ)"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newHookSecret}
                    onChange={(e) => setNewHookSecret(e.target.value)}
                    placeholder="Secret HMAC (tùy chọn)"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    value={newHookUrl}
                    onChange={(e) => setNewHookUrl(e.target.value)}
                    placeholder="https://internal-erp.example.com/webhooks/accwork"
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-4 py-2 text-sm font-bold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Thêm Webhook
                  </button>
                </div>
              </form>

              {intWebhooks.length === 0 ? (
                <div className="p-4 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                  Chưa đăng ký Webhook nào. Khi thêm Webhook, mỗi lần cập nhật công ty, tờ khai thuế hoặc công việc sẽ tự động gửi JSON kèm chữ ký HMAC-SHA256.
                </div>
              ) : (
                <div className="space-y-2">
                  {intWebhooks.map((w) => (
                    <div
                      key={w.id}
                      className="p-3 border border-slate-200 rounded-lg bg-slate-50/70 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900">{w.name}</div>
                        <div className="text-xs text-blue-700 truncate">{w.targetUrl}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Trạng thái: <strong>{w.lastStatus || 'READY'}</strong>
                          {w.lastTriggeredAt ? ` · ${new Date(w.lastTriggeredAt).toLocaleString('vi-VN')}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await api.testIntegrationWebhook(w.id);
                            showToast(`Đã gửi thử Webhook (${r.status})`);
                            fetchIntegration();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Gửi thử
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteIntegrationWebhook(w.id);
                            fetchIntegration();
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {webhookLogs.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <div className="text-xs font-bold text-slate-700 mb-1.5">Lịch sử gửi Webhook gần nhất:</div>
                  <div className="space-y-1 max-h-28 overflow-y-auto text-xs">
                    {webhookLogs.slice(0, 8).map((wl: any) => (
                      <div key={wl.id} className="flex justify-between text-slate-600">
                        <span className="truncate">{wl.event} → {wl.targetUrl}</span>
                        <span className="font-semibold shrink-0 ml-2">{wl.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Endpoint Reference & Sample cURL */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="font-bold text-base text-slate-900">
                Tài liệu tích hợp REST API v1 cho phần mềm nội bộ
              </div>
              <div className="text-sm text-slate-600 space-y-1">
                <div>• <code className="font-mono font-bold text-blue-700">GET {originUrl}/api/v1/integration/ping</code> — Kiểm tra kết nối</div>
                <div>• <code className="font-mono font-bold text-blue-700">GET {originUrl}/api/v1/integration/companies</code> — Lấy toàn bộ công ty &amp; hộ KD</div>
                <div>• <code className="font-mono font-bold text-blue-700">GET {originUrl}/api/v1/integration/tax-filings?year=2026</code> — Tình hình kê khai thuế</div>
                <div>• <code className="font-mono font-bold text-blue-700">GET {originUrl}/api/v1/integration/bank-accounts</code> — Ngân hàng &amp; khoản vay</div>
                <div>• <code className="font-mono font-bold text-blue-700">GET {originUrl}/api/v1/integration/contacts</code> — Danh bạ cán bộ quản lý</div>
                <div>• <code className="font-mono font-bold text-blue-700">GET {originUrl}/api/v1/integration/export</code> — Trích xuất toàn bộ JSON</div>
                <div>• <code className="font-mono font-bold text-emerald-700">POST {originUrl}/api/v1/integration/import</code> — Đẩy công ty từ phần mềm khác vào AccWork</div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-bold text-slate-700">Ví dụ lệnh gọi cURL:</span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      `curl -H "x-api-key: ${selectedTestKey || 'YOUR_API_KEY'}" "${originUrl}/api/v1/integration/export"`,
                      'curl_sample',
                      'lệnh cURL'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                >
                  {copiedId === 'curl_sample' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  Chép cURL
                </button>
              </div>
              <pre className="bg-slate-900 text-slate-100 p-3.5 rounded-xl font-mono text-xs overflow-x-auto">
{`curl -H "x-api-key: ${selectedTestKey || 'accw_live_...'}" \\
  "${originUrl}/api/v1/integration/export"`}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: POSTGRESQL & SQL BACKUP */}
      {mainSection === 'postgres' && (
        <div className="space-y-5">
          {/* Health Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2.5 rounded-lg shrink-0 ${
                    dbHealth.connected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  <Database className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      Trạng thái lưu trữ: <code className="font-mono text-blue-700">{dbHealth.database}</code>
                    </h3>
                    {dbHealth.loading ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-lg">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang kiểm tra...
                      </span>
                    ) : dbHealth.connected ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Đang hoạt động ({dbHealth.postgresConnected ? 'PostgreSQL' : 'Local Store JSON'})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                        <AlertCircle className="w-3.5 h-3.5" /> Chưa kết nối PostgreSQL
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 mt-1">
                    Hỗ trợ chạy ngay với bộ lưu trữ bền vững nội bộ hoặc kết nối PostgreSQL qua biến môi trường <code className="font-mono bg-slate-100 px-1 rounded">DATABASE_URL</code>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={fetchHealth}
                  disabled={dbHealth.loading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${dbHealth.loading ? 'animate-spin' : ''}`} />
                  Kiểm tra
                </button>
                <button
                  type="button"
                  onClick={handleRunMigration}
                  disabled={migrationRunning}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                >
                  <Zap className={`w-4 h-4 ${migrationRunning ? 'animate-spin' : ''}`} />
                  Auto-Migration
                </button>
                <button
                  type="button"
                  onClick={handlePurgeLogs}
                  disabled={purgeRunning}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-amber-600" />
                  Dọn log (&gt;3 tháng)
                </button>
                <button
                  type="button"
                  onClick={handleSyncAllToPostgres}
                  disabled={syncRunning}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  <UploadCloud className={`w-4 h-4 ${syncRunning ? 'animate-spin' : ''}`} />
                  Đồng bộ dữ liệu
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-slate-100">
              {[
                { label: 'Công ty / Hộ KD', key: 'companies', fallback: companies.length },
                { label: 'Tài khoản', key: 'accounts', fallback: 1 },
                { label: 'Tờ khai thuế', key: 'tax_filings', fallback: taxFilings.length },
                { label: 'Tài khoản NH', key: 'bank_accounts', fallback: bankAccounts.length },
                { label: 'Trang truy cập', key: 'portal_credentials', fallback: portalCredentials.length },
                { label: 'Nhập liệu', key: 'data_entries', fallback: dataEntries.length },
              ].map((item) => {
                const count =
                  dbHealth.connected && dbHealth.tableCounts[item.key] !== undefined
                    ? dbHealth.tableCounts[item.key]
                    : item.fallback;
                return (
                  <div key={item.key} className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
                    <div className="text-xs font-bold text-slate-500 truncate">{item.label}</div>
                    <div className="text-base font-bold tabular-nums text-slate-900 mt-0.5">
                      {count} <span className="text-xs font-normal text-slate-500">dòng</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SQL Export Banner */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-base font-bold text-slate-900">
                <Server className="w-4 h-4 text-blue-700" />
                Trích xuất Schema &amp; Dữ liệu SQL (PostgreSQL 14+)
              </div>
              <p className="text-sm text-slate-600">
                Tải trực tiếp file cấu trúc bảng <code className="font-mono bg-slate-100 px-1 rounded">.sql</code> hoặc toàn bộ dữ liệu thực tế hiện có.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  downloadTextFile('01_schema_postgresql.sql', POSTGRES_SCHEMA_SQL);
                  showToast('Đã tải file 01_schema_postgresql.sql');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4 text-blue-700" />
                Tải Schema (.sql)
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(`02_accwork_data_${new Date().toISOString().slice(0, 10)}.sql`, liveSql);
                  showToast(`Đã tải dữ liệu SQL (${companies.length} đơn vị)`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Xuất Data thật ({companies.length} ĐV)
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile('02_seed_sample_data.sql', POSTGRES_SAMPLE_SEED_SQL);
                  showToast('Đã tải file dữ liệu mẫu 02_seed_sample_data.sql');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Tải Data mẫu (.sql)
              </button>
            </div>
          </div>

          {/* PG Subtabs */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 pt-3 border-b border-slate-200 flex flex-wrap gap-1">
              {[
                { id: 'status', label: 'Cấu hình .env & Docker', icon: <Activity className="w-4 h-4" /> },
                { id: 'schema', label: 'Sơ đồ bảng & Schema SQL', icon: <Layers className="w-4 h-4" /> },
                { id: 'live-sql', label: `SQL dữ liệu thật (${companies.length} ĐV)`, icon: <FileCode2 className="w-4 h-4" /> },
                { id: 'sample', label: 'SQL dữ liệu mẫu', icon: <FolderGit2 className="w-4 h-4" /> },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPgSubTab(t.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                    pgSubTab === t.id
                      ? 'border-blue-700 text-blue-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>

            <div className="p-5 text-sm">
              {pgSubTab === 'status' && (
                <div className="space-y-5">
                  {/* Readiness Checklist: Required Files & SQL Status */}
                  <div className="border border-blue-200 bg-blue-50/40 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-base text-slate-900">
                        Kiểm tra Mức độ Sẵn sàng Kết nối SQL ({sqlReadiness?.sqlEngine || 'PostgreSQL 14+'})
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-bold border ${
                          sqlReadiness?.postgresConnected
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {sqlReadiness?.postgresConnected
                          ? `Đã kết nối PostgreSQL (${sqlReadiness.serverVersion || 'OK'})`
                          : 'Đang chạy Local Store JSON (Chưa kết nối PostgreSQL)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
                        <div className="font-bold text-slate-900 flex items-center justify-between">
                          <span>1. File .env</span>
                          <span className={sqlReadiness?.files.envFile && sqlReadiness?.envDatabaseConfigured ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                            {sqlReadiness?.files.envFile && sqlReadiness?.envDatabaseConfigured ? 'Sẵn sàng' : 'Cần tạo'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Copy từ <code className="font-mono">.env.example</code> thành <code className="font-mono">.env</code> và điền <code className="font-mono">DATABASE_URL</code>.
                        </p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
                        <div className="font-bold text-slate-900 flex items-center justify-between">
                          <span>2. docker-compose.yml</span>
                          <span className={sqlReadiness?.files.dockerCompose ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                            {sqlReadiness?.files.dockerCompose ? 'Đã có sẵn' : 'Thiếu'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Bật PostgreSQL 16 + tạo sẵn database <code className="font-mono">accwork_db</code> bằng 1 lệnh Docker.
                        </p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
                        <div className="font-bold text-slate-900 flex items-center justify-between">
                          <span>3. 01_schema_postgresql.sql</span>
                          <span className={sqlReadiness?.files.schemaSql ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                            {sqlReadiness?.files.schemaSql ? 'Đã có sẵn' : 'Thiếu'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Đủ toàn bộ 18 bảng &amp; cột cho 12 tính năng (hoặc bấm nút Auto-Migration).
                        </p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
                        <div className="font-bold text-slate-900 flex items-center justify-between">
                          <span>4. 02_seed_sample_data.sql</span>
                          <span className={sqlReadiness?.files.seedSql ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                            {sqlReadiness?.files.seedSql ? 'Đã có sẵn' : 'Thiếu'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Dữ liệu SQL mẫu ban đầu (tùy chọn nạp nếu muốn thử nhanh).
                        </p>
                      </div>
                    </div>

                    {dbHealth.postgresError && !dbHealth.postgresConnected && (
                      <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        <strong>Chi tiết kiểm tra SQL:</strong> {dbHealth.postgresError}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          downloadTextFile(
                            '.env.example',
                            `PORT=3000\nDATABASE_URL="postgresql://postgres:postgres@localhost:5432/accwork_db"\n`
                          );
                          showToast('Đã tải mẫu cấu hình .env.example');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-blue-700" />
                        Tải mẫu .env
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadTextFile(
                            'docker-compose.yml',
                            `services:\n  postgres:\n    image: postgres:16-alpine\n    container_name: accwork_postgres\n    restart: unless-stopped\n    environment:\n      POSTGRES_DB: accwork_db\n      POSTGRES_USER: postgres\n      POSTGRES_PASSWORD: \${PGPASSWORD:-postgres}\n    ports:\n      - "5432:5432"\n    volumes:\n      - accwork_pgdata:/var/lib/postgresql/data\nvolumes:\n  accwork_pgdata:\n`
                          );
                          showToast('Đã tải file docker-compose.yml');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-blue-700" />
                        Tải docker-compose.yml
                      </button>
                    </div>
                  </div>

                  {/* Step-by-step instructions */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-blue-700" />
                        Bước 1: Bật PostgreSQL (Docker hoặc cài đặt trực tiếp)
                      </div>
                      <pre className="bg-slate-900 text-slate-100 p-3.5 rounded-lg overflow-x-auto font-mono text-xs">
{`# Cách 1 (Nhanh nhất - dùng file docker-compose.yml có sẵn):
docker compose up -d

# Cách 2 (Chạy lệnh Docker đơn):
docker run --name accwork_db \\
  -e POSTGRES_DB=accwork_db \\
  -e POSTGRES_PASSWORD=postgres \\
  -p 5432:5432 -d postgres:16-alpine`}
                      </pre>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                      <div className="font-bold text-slate-900">
                        Bước 2 &amp; 3: Tạo file .env ở thư mục gốc &amp; Khởi tạo bảng
                      </div>
                      <pre className="bg-slate-900 text-slate-100 p-3.5 rounded-lg overflow-x-auto font-mono text-xs">
{`# Trong file .env (copy từ .env.example):
PORT=3000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/accwork_db"

# Hoặc dùng Cloud PostgreSQL (Supabase / Neon / Cloud SQL):
# DATABASE_URL="postgresql://user:pass@host:5432/dbname?sslmode=require"

# Sau khi khởi động lại server -> bấm "Auto-Migration" -> "Đồng bộ dữ liệu"`}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              {pgSubTab === 'schema' && (
                <div className="space-y-4">
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2.5 font-bold w-52">Tên bảng</th>
                          <th className="px-3 py-2.5 font-bold w-60">Nghiệp vụ</th>
                          <th className="px-3 py-2.5 font-bold">Mô tả &amp; Cột chính</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {SCHEMA_TABLES.map((t) => (
                          <tr key={t.table}>
                            <td className="px-3 py-2 font-mono font-bold text-blue-800">{t.table}</td>
                            <td className="px-3 py-2 font-semibold text-slate-900">{t.title}</td>
                            <td className="px-3 py-2 text-slate-600">{t.purpose}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {pgSubTab === 'live-sql' && (
                <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl overflow-auto max-h-[420px] font-mono text-xs">
                  {liveSql}
                </pre>
              )}

              {pgSubTab === 'sample' && (
                <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl overflow-auto max-h-[420px] font-mono text-xs">
                  {POSTGRES_SAMPLE_SEED_SQL}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Excel Modals */}
      <BulkImportCompaniesModal
        open={excelModalOpen}
        entityScope={excelScope}
        onClose={() => setExcelModalOpen(false)}
      />
      <BulkImportBanksModal
        isOpen={bankExcelModalOpen}
        onClose={() => setBankExcelModalOpen(false)}
      />
    </div>
  );
};
