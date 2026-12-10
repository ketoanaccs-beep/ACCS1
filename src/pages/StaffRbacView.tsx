import React, { useState } from 'react';
import {
  Check,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { useAuth } from '../contexts/AuthContext';
import {
  AppAccount,
  CreateAccountInput,
  ROLE_LABELS,
  ROLE_SHORT_LABELS,
  UserRole,
} from '../types/models';

export const StaffRbacView: React.FC = () => {
  const {
    accounts,
    createAccount,
    updateAccount,
    resetUserPassword,
    toggleAccountActive,
    deleteAccount,
  } = useWorkspace();
  const { isAdmin, currentAccount } = useAuth();

  // Modal: Create New Sub-Account
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateAccountInput>({
    username: '',
    passwordPlain: '',
    displayName: '',
    shortName: '',
    title: 'Kế toán viên',
    department: 'Phòng Kế toán',
    role: 'ADD_ONLY',
  });

  // Modal: Edit Account
  const [editingAccount, setEditingAccount] = useState<AppAccount | null>(null);
  const [editForm, setEditForm] = useState<{
    displayName: string;
    shortName: string;
    title: string;
    department: string;
    role: UserRole;
  }>({
    displayName: '',
    shortName: '',
    title: '',
    department: '',
    role: 'ADD_ONLY',
  });

  // Modal: Reset Password for User
  const [resetModalAccount, setResetModalAccount] = useState<AppAccount | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('123456');
  const [resetError, setResetError] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<AppAccount | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openCreate = () => {
    setErrorMsg(null);
    setCreateForm({
      username: '',
      passwordPlain: '123456',
      displayName: '',
      shortName: '',
      title: 'Kế toán viên',
      department: 'Phòng Kế toán',
      role: 'ADD_ONLY',
    });
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!createForm.username.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!createForm.passwordPlain || createForm.passwordPlain.trim().length < 6) {
      setErrorMsg('Mật khẩu tối thiểu 6 ký tự.');
      return;
    }
    if (!createForm.displayName.trim()) {
      setErrorMsg('Vui lòng nhập họ tên nhân viên.');
      return;
    }

    await createAccount(createForm);
    setCreateModalOpen(false);
  };

  const openEdit = (acc: AppAccount) => {
    setEditingAccount(acc);
    setEditForm({
      displayName: acc.displayName,
      shortName: acc.shortName,
      title: acc.title || '',
      department: acc.department || '',
      role: acc.role,
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;

    await updateAccount(editingAccount.id, editForm);
    setEditingAccount(null);
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModalAccount) return;
    setResetError(null);
    if (!resetNewPassword.trim() || resetNewPassword.trim().length < 6) {
      setResetError('Mật khẩu tối thiểu 6 ký tự.');
      return;
    }

    await resetUserPassword(resetModalAccount.id, resetNewPassword);
    setResetModalAccount(null);
  };

  const handleDeleteSubmit = async () => {
    if (!confirmDelete) return;
    await deleteAccount(confirmDelete.id);
    setConfirmDelete(null);
  };

  return (
    <div className="space-y-6">
      {/* RBAC Matrix Explanation */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Ma trận phân quyền tài khoản theo cấp bậc
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Tài khoản bạn đang dùng: <strong className="text-slate-900">{currentAccount?.displayName}</strong> ({currentAccount ? ROLE_SHORT_LABELS[currentAccount.role] : ''})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Cấp bậc quyền</th>
                <th className="px-4 py-2.5 font-semibold text-center">Xem & Trích xuất hồ sơ</th>
                <th className="px-4 py-2.5 font-semibold text-center">Thêm mới & Giao việc</th>
                <th className="px-4 py-2.5 font-semibold text-center">Sửa & Xóa dữ liệu</th>
                <th className="px-4 py-2.5 font-semibold text-center">Quản lý cấp tài khoản</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                {
                  role: 'ADMIN' as UserRole,
                  desc: 'Quản trị viên — Toàn quyền hệ thống, cấp tài khoản, đổi phân quyền, đặt lại mật khẩu',
                  read: true,
                  add: true,
                  editDel: true,
                  admin: true,
                },
                {
                  role: 'FULL_ACCESS' as UserRole,
                  desc: 'Kế toán trưởng / Trưởng phòng — Thêm, sửa, xóa toàn bộ 5 nghiệp vụ kế toán & công ty',
                  read: true,
                  add: true,
                  editDel: true,
                  admin: false,
                },
                {
                  role: 'ADD_ONLY' as UserRole,
                  desc: 'Nhân viên thực hiện — Xem & thêm mới, cập nhật ghi chú việc giao cho mình, không xóa sửa dữ liệu gốc',
                  read: true,
                  add: true,
                  editDel: false,
                  admin: false,
                },
                {
                  role: 'READ_ONLY' as UserRole,
                  desc: 'Khách / Kiểm soát viên — Chỉ xem dữ liệu và trích xuất báo cáo, không thêm sửa xóa',
                  read: true,
                  add: false,
                  editDel: false,
                  admin: false,
                },
              ].map((row) => (
                <tr key={row.role}>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{ROLE_LABELS[row.role]}</div>
                    <div className="text-[11px] text-slate-500">{row.desc}</div>
                  </td>
                  {[row.read, row.add, row.editDel, row.admin].map((ok, i) => (
                    <td key={i} className="px-4 py-2.5 text-center">
                      {ok ? (
                        <Check className="w-4 h-4 text-emerald-600 inline-block" />
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Main Account Manager (Trình Quản lý Tài khoản - Zalo style) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Danh sách tài khoản nội bộ ({accounts.length})
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Quản trị viên trực tiếp cấp tên đăng nhập, mật khẩu ban đầu và phân quyền. Nhân viên sau khi đăng nhập có thể tự đổi mật khẩu theo ý muốn.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl whitespace-nowrap shadow-xs transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Cấp tài khoản mới cho nhân viên
            </button>
          )}
        </div>

        {accounts.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p>Chưa có tài khoản nào trong hệ thống.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tên đăng nhập</th>
                  <th className="px-4 py-3 font-semibold">Họ tên nhân viên</th>
                  <th className="px-4 py-3 font-semibold">Tên viết tắt</th>
                  <th className="px-4 py-3 font-semibold">Chức vụ / Phòng ban</th>
                  <th className="px-4 py-3 font-semibold">Cấp bậc quyền</th>
                  <th className="px-4 py-3 font-semibold">Loại tài khoản</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  {isAdmin && <th className="px-4 py-3 font-semibold text-right">Thao tác quản trị</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((acc) => {
                  const isCurrent = currentAccount?.id === acc.id;
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-blue-700">
                        {acc.username}
                        {isCurrent && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-sans font-medium bg-blue-100 text-blue-800">
                            Bạn
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{acc.displayName}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold">
                          {acc.shortName}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {acc.title || '—'}
                        {acc.department ? ` · ${acc.department}` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            acc.role === 'ADMIN'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : acc.role === 'FULL_ACCESS'
                              ? 'bg-purple-50 text-purple-700 border border-purple-200'
                              : acc.role === 'ADD_ONLY'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}
                        >
                          {ROLE_SHORT_LABELS[acc.role]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {acc.isSystemAdmin ? (
                          <span className="text-amber-700 font-medium flex items-center gap-1">
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                            Quản trị viên gốc
                          </span>
                        ) : (
                          <span className="text-slate-600">Tài khoản con</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            acc.active ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              acc.active ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          {acc.active ? 'Hoạt động' : 'Đang khóa'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {/* Reset password button */}
                            <button
                              type="button"
                              onClick={() => {
                                setResetError(null);
                                setResetModalAccount(acc);
                                setResetNewPassword('123456');
                              }}
                              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                              title="Đặt lại mật khẩu cho nhân viên"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>

                            {/* Edit info & role button */}
                            <button
                              type="button"
                              onClick={() => openEdit(acc)}
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              title="Sửa thông tin / Phân quyền"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            {/* Lock / Unlock button (except system admin) */}
                            {!acc.isSystemAdmin && (
                              <button
                                type="button"
                                onClick={() => toggleAccountActive(acc.id)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  acc.active
                                    ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                    : 'text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50'
                                }`}
                                title={acc.active ? 'Tạm khóa tài khoản' : 'Mở khóa tài khoản'}
                              >
                                {acc.active ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                              </button>
                            )}

                            {/* Delete button (except system admin) */}
                            {!acc.isSystemAdmin && (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(acc)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Xóa tài khoản"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Create Account */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-blue-700 to-indigo-800 text-white">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-blue-200" />
                <h3 className="font-bold text-base">Cấp tài khoản mới cho nhân viên</h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên đăng nhập <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={createForm.username}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, username: e.target.value.toLowerCase().replace(/\s+/g, '') })
                    }
                    placeholder="mai.ketoan"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-mono"
                    required
                  />
                  <p className="text-[11px] text-slate-400 mt-0.5">Viết liền không dấu</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu ban đầu <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={createForm.passwordPlain}
                    onChange={(e) => setCreateForm({ ...createForm, passwordPlain: e.target.value })}
                    placeholder="123456"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-mono"
                    required
                  />
                  <p className="text-[11px] text-slate-400 mt-0.5">Tối thiểu 6 ký tự</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ và tên nhân viên <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={createForm.displayName}
                    onChange={(e) => setCreateForm({ ...createForm, displayName: e.target.value })}
                    placeholder="Nguyễn Thị Mai"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên viết tắt (Cột phụ trách)
                  </label>
                  <input
                    type="text"
                    value={createForm.shortName}
                    onChange={(e) => setCreateForm({ ...createForm, shortName: e.target.value })}
                    placeholder="MAI"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chức vụ
                  </label>
                  <input
                    type="text"
                    value={createForm.title}
                    onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                    placeholder="Kế toán viên"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phòng ban
                  </label>
                  <input
                    type="text"
                    value={createForm.department}
                    onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                    placeholder="Phòng Kế toán"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cấp bậc phân quyền <span className="text-rose-500">*</span>
                </label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as UserRole })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="FULL_ACCESS">Thêm · Sửa · Xóa (Kế toán trưởng / Quản lý)</option>
                  <option value="ADD_ONLY">Xem & Thêm (Nhân viên kế toán - mặc định)</option>
                  <option value="READ_ONLY">Chỉ đọc (Kiểm soát viên / Báo cáo)</option>
                  <option value="ADMIN">Quản trị viên (Toàn quyền hệ thống)</option>
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs cursor-pointer"
                >
                  Cấp tài khoản ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Account & Role */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-blue-700 to-indigo-800 text-white">
              <div className="flex items-center gap-2.5">
                <Edit3 className="w-5 h-5 text-blue-200" />
                <div>
                  <h3 className="font-bold text-base">Cập nhật tài khoản</h3>
                  <p className="text-xs text-blue-100 font-mono">@{editingAccount.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ và tên
                </label>
                <input
                  type="text"
                  value={editForm.displayName}
                  onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên viết tắt (hiển thị trên các cột bảng)
                </label>
                <input
                  type="text"
                  value={editForm.shortName}
                  onChange={(e) => setEditForm({ ...editForm, shortName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 uppercase"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chức vụ
                  </label>
                  <input
                    type="text"
                    value={editForm.title}
                    onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phòng ban
                  </label>
                  <input
                    type="text"
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cấp bậc quyền
                </label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                  disabled={editingAccount.isSystemAdmin}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
                >
                  <option value="FULL_ACCESS">Thêm · Sửa · Xóa (Kế toán trưởng / Quản lý)</option>
                  <option value="ADD_ONLY">Xem & Thêm (Nhân viên kế toán)</option>
                  <option value="READ_ONLY">Chỉ đọc (Kiểm soát viên / Báo cáo)</option>
                  <option value="ADMIN">Quản trị viên (Toàn quyền hệ thống)</option>
                </select>
                {editingAccount.isSystemAdmin && (
                  <p className="text-[11px] text-amber-600 mt-1">
                    Tài khoản Quản trị viên gốc luôn giữ quyền ADMIN.
                  </p>
                )}
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingAccount(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl shadow-xs cursor-pointer"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Admin Reset Password for Sub-Account */}
      {resetModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-amber-600 to-amber-700 text-white">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-amber-200" />
                <h3 className="font-bold text-base">Đặt lại mật khẩu</h3>
              </div>
              <button
                type="button"
                onClick={() => setResetModalAccount(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="p-6 space-y-4">
              {resetError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm">
                  {resetError}
                </div>
              )}
              <div className="text-sm text-slate-600 leading-relaxed">
                Đặt lại mật khẩu cho tài khoản{' '}
                <strong className="text-slate-900">@{resetModalAccount.username}</strong> ({resetModalAccount.displayName}):
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Mật khẩu mới
                </label>
                <input
                  type="text"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="123456"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResetModalAccount(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs cursor-pointer"
                >
                  Đổi mật khẩu ngay
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 border border-slate-200 space-y-4">
            <h3 className="font-bold text-base text-slate-900">Xác nhận xóa tài khoản?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn xóa tài khoản{' '}
              <strong className="text-rose-600">@{confirmDelete.username}</strong> ({confirmDelete.displayName})? Nhân viên này sẽ không thể đăng nhập vào hệ thống nữa.
            </p>
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleDeleteSubmit}
                className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs cursor-pointer"
              >
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
