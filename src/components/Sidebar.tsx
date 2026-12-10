import React, { useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  Globe,
  History,
  KeyRound,
  Landmark,
  LayoutDashboard,
  ListTodo,
  LogOut,
  PhoneCall,
  Share2,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { EntityType, NavSection, ROLE_SHORT_LABELS } from '../types/models';
import { useAuth } from '../contexts/AuthContext';
import { ChangePasswordModal } from './ChangePasswordModal';

interface SidebarProps {
  active: NavSection;
  entityScope: EntityType;
  onSelect: (section: NavSection, scope?: EntityType) => void;
  hkdCount: number;
  dnCount: number;
  contactsCount?: number;
  myPendingByScope: { hkd: number; dn: number };
  overdueCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SCOPED_MODULES: { id: NavSection; label: string; icon: React.ReactNode }[] = [
  { id: 'tax', label: '1. Quản lý kê khai', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
  { id: 'banks', label: '2. Theo dõi ngân hàng', icon: <Landmark className="w-3.5 h-3.5" /> },
  { id: 'portals', label: '3. Trang truy cập', icon: <Globe className="w-3.5 h-3.5" /> },
  { id: 'data-entry', label: '4. Quản lý nhập liệu', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
  { id: 'tasks', label: '5. Công việc hằng ngày', icon: <ListTodo className="w-3.5 h-3.5" /> },
];

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  entityScope,
  onSelect,
  hkdCount,
  dnCount,
  contactsCount = 0,
  myPendingByScope,
  overdueCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const { currentAccount, logout, isAdmin } = useAuth();
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<EntityType, boolean>>({
    HO_KINH_DOANH: entityScope === 'HO_KINH_DOANH',
    DOANH_NGHIEP: entityScope === 'DOANH_NGHIEP',
  });

  const isScopedSection =
    active === 'companies' ||
    active === 'tax' ||
    active === 'banks' ||
    active === 'portals' ||
    active === 'data-entry' ||
    active === 'tasks';

  const handleNav = (id: NavSection, scope?: EntityType) => {
    if (scope) {
      setOpenGroups((prev) => ({ ...prev, [scope]: true }));
    }
    onSelect(id, scope);
    onCloseMobile();
  };

  const toggleGroup = (scope: EntityType) => {
    setOpenGroups((prev) => {
      const nextOpen = !prev[scope];
      return { ...prev, [scope]: nextOpen };
    });
    if (entityScope !== scope || !isScopedSection) {
      onSelect(isScopedSection ? active : 'companies', scope);
    }
  };

  const scopeBlocks: {
    scope: EntityType;
    title: string;
    listLabel: string;
    count: number;
    pendingTasks: number;
    icon: React.ReactNode;
  }[] = [
    {
      scope: 'HO_KINH_DOANH',
      title: '1. Hộ kinh doanh',
      listLabel: 'Danh sách Hộ KD',
      count: hkdCount,
      pendingTasks: myPendingByScope.hkd,
      icon: <Store className="w-4 h-4" />,
    },
    {
      scope: 'DOANH_NGHIEP',
      title: '2. Doanh nghiệp',
      listLabel: 'Danh sách Doanh nghiệp',
      count: dnCount,
      pendingTasks: myPendingByScope.dn,
      icon: <Building2 className="w-4 h-4" />,
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64 select-none">
      {/* Brand Header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          AccWork
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Đóng thanh điều hướng"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {/* Overview */}
        <div>
          <div className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
            Tổng quan
          </div>
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              active === 'dashboard'
                ? 'bg-blue-50 text-blue-700 font-semibold'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0 truncate">
              <LayoutDashboard
                className={`w-4 h-4 ${active === 'dashboard' ? 'text-blue-600' : 'text-slate-400'}`}
              />
              <span className="truncate">Bảng điều khiển</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleNav('contacts')}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 mt-0.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              active === 'contacts'
                ? 'bg-blue-50 text-blue-700 font-semibold'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0 truncate">
              <PhoneCall
                className={`w-4 h-4 ${active === 'contacts' ? 'text-blue-600' : 'text-slate-400'}`}
              />
              <span className="truncate">Cán bộ quản lý</span>
            </span>
            {contactsCount > 0 && (
              <span className="text-xs tabular-nums text-slate-500 font-semibold">
                {contactsCount}
              </span>
            )}
          </button>
        </div>

        {/* Two Scoped Entity Divisions: 1. Hộ kinh doanh & 2. Doanh nghiệp */}
        <div className="space-y-2">
          <div className="px-2.5 text-[11px] font-semibold tracking-wide text-slate-400">
            Phân hệ quản lý & 5 nghiệp vụ
          </div>

          {scopeBlocks.map((block) => {
            const isExpanded = openGroups[block.scope];
            const isScopeActive = isScopedSection && entityScope === block.scope;

            return (
              <div key={block.scope} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(block.scope)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    isScopeActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span className={isScopeActive ? 'text-blue-300' : 'text-slate-500'}>
                      {block.icon}
                    </span>
                    <span className="truncate">{block.title}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isScopeActive ? 'text-slate-300' : 'text-slate-400'
                      }`}
                    >
                      {block.count}
                    </span>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 opacity-75" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="pl-3 pt-1 pb-1.5 space-y-0.5">
                    {/* Master list for this scope */}
                    <button
                      type="button"
                      onClick={() => handleNav('companies', block.scope)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        active === 'companies' && entityScope === block.scope
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        <span className="text-slate-400">{block.icon}</span>
                        <span className="truncate">{block.listLabel}</span>
                      </span>
                    </button>

                    {/* 5 Accounting Modules scoped to this entity type */}
                    {SCOPED_MODULES.map((mod) => {
                      const isActive = active === mod.id && entityScope === block.scope;
                      return (
                        <button
                          key={`${block.scope}_${mod.id}`}
                          type="button"
                          onClick={() => handleNav(mod.id, block.scope)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-blue-50 text-blue-700 font-semibold'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0 truncate">
                            <span className={isActive ? 'text-blue-600' : 'text-slate-400'}>
                              {mod.icon}
                            </span>
                            <span className="truncate">{mod.label}</span>
                          </span>
                          {mod.id === 'tasks' && block.pendingTasks > 0 && (
                            <span
                              className={`text-[11px] font-mono tabular-nums shrink-0 ${
                                overdueCount > 0 ? 'text-red-600 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              {block.pendingTasks}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* System & Admin */}
        <div>
          <div className="px-2.5 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
            Hệ thống & Quản trị
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => handleNav('logs')}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active === 'logs'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <History className={`w-4 h-4 ${active === 'logs' ? 'text-blue-600' : 'text-slate-400'}`} />
              <span className="truncate">Nhật ký lưu trữ</span>
            </button>
            <button
              type="button"
              onClick={() => handleNav('staff')}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active === 'staff'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ShieldCheck
                className={`w-4 h-4 ${active === 'staff' ? 'text-blue-600' : 'text-slate-400'}`}
              />
              <span className="truncate">
                {isAdmin ? 'Nhân sự & Phân quyền' : 'Danh sách nhân sự'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleNav('postgres')}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active === 'postgres'
                  ? 'bg-blue-50 text-blue-700 font-semibold'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Share2
                className={`w-4 h-4 ${active === 'postgres' ? 'text-blue-600' : 'text-slate-400'}`}
              />
              <span className="truncate">Cổng kết nối &amp; Dữ liệu</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Current Account Footer */}
      <div className="p-3.5 border-t border-slate-200 bg-slate-50/70 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
              <span className="truncate">{currentAccount?.displayName || 'Nhân viên'}</span>
            </div>
            <div className="text-xs text-slate-500 truncate flex items-center gap-1">
              <span className="font-mono text-blue-600 font-medium">@{currentAccount?.username}</span>
              <span>•</span>
              <span>{currentAccount ? ROLE_SHORT_LABELS[currentAccount.role] : ''}</span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowChangePassword(true)}
              title="Đổi mật khẩu"
              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={logout}
              title="Đăng xuất"
              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 no-print">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full">{sidebarContent}</div>
        </div>
      )}
      <ChangePasswordModal
        isOpen={showChangePassword}
        onClose={() => setShowChangePassword(false)}
      />
    </>
  );
};
