import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import {
  AppAccount,
  clampStr,
  FIELD_LIMITS,
  UserRole,
} from '../types/models';

const SESSION_KEY = 'accwork_account_session';

interface SessionData {
  accountId: string;
  username: string;
}

interface AuthContextValue {
  currentAccount: AppAccount | null;
  loading: boolean;
  authError: string | null;
  adminExists: boolean | null;
  login: (username: string, passwordPlain: string) => Promise<boolean>;
  logout: () => void;
  changePassword: (oldPasswordPlain: string, newPasswordPlain: string) => Promise<{ success: boolean; message: string }>;
  initAdminAccount: (params: {
    username: string;
    passwordPlain: string;
    displayName: string;
    shortName: string;
  }) => Promise<boolean>;
  resetAdminAccount: (newPasswordPlain?: string) => Promise<{ success: boolean; message: string; username?: string }>;
  role: UserRole;
  isAdmin: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canAdd: boolean;
  clearAuthError: () => void;
  refreshAdminStatus: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentAccount, setCurrentAccount] = useState<AppAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminExists, setAdminExists] = useState<boolean | null>(null);

  const checkAdminExists = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.checkAdmin();
      setAdminExists(res.hasAdmin);
      return res.hasAdmin;
    } catch {
      setAdminExists(false);
      return false;
    }
  }, []);

  // Restore session from localStorage on startup
  useEffect(() => {
    const restoreSession = async () => {
      await checkAdminExists();

      try {
        const stored = localStorage.getItem(SESSION_KEY);
        if (!stored) {
          setLoading(false);
          return;
        }

        const session: SessionData = JSON.parse(stored);
        if (!session?.accountId) {
          localStorage.removeItem(SESSION_KEY);
          setLoading(false);
          return;
        }

        const accounts = await api.getAccounts();
        const found = accounts.find((a) => a.id === session.accountId && a.active);

        if (found) {
          setCurrentAccount(found);
        } else {
          localStorage.removeItem(SESSION_KEY);
          setCurrentAccount(null);
        }
      } catch {
        localStorage.removeItem(SESSION_KEY);
        setCurrentAccount(null);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();
  }, [checkAdminExists]);

  const login = async (rawUsername: string, passwordPlain: string): Promise<boolean> => {
    setAuthError(null);
    const cleanUsername = rawUsername.trim().toLowerCase();

    if (!cleanUsername || !passwordPlain.trim()) {
      setAuthError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return false;
    }

    try {
      const res = await api.login(cleanUsername, passwordPlain);
      if (!res.account.active) {
        setAuthError('Tài khoản này hiện đang bị tạm khóa. Vui lòng liên hệ Quản trị viên để kích hoạt lại.');
        return false;
      }

      setCurrentAccount(res.account);
      const sessionData: SessionData = {
        accountId: res.account.id,
        username: res.account.username,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
      return true;
    } catch (err: any) {
      setAuthError(err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại tên đăng nhập hoặc mật khẩu.');
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    setCurrentAccount(null);
    setAuthError(null);
  };

  const changePassword = async (
    oldPasswordPlain: string,
    newPasswordPlain: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!currentAccount) {
      return { success: false, message: 'Bạn chưa đăng nhập.' };
    }

    if (!newPasswordPlain || newPasswordPlain.trim().length < 6) {
      return { success: false, message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
    }

    try {
      const res = await api.changeAccountPassword(currentAccount.id, {
        oldPasswordPlain,
        newPasswordPlain,
      });
      return { success: res.success, message: res.message || 'Đổi mật khẩu thành công!' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu cũ.' };
    }
  };

  const initAdminAccount = async ({
    username,
    passwordPlain,
    displayName,
    shortName,
  }: {
    username: string;
    passwordPlain: string;
    displayName: string;
    shortName: string;
  }): Promise<boolean> => {
    setAuthError(null);
    const cleanUser = clampStr(username.toLowerCase(), 64);
    const cleanName = clampStr(displayName, FIELD_LIMITS.displayName) || 'Quản trị viên';
    const cleanShort = clampStr(shortName, FIELD_LIMITS.shortName) || 'ADMIN';

    if (!cleanUser || cleanUser.length < 3) {
      setAuthError('Tên đăng nhập quản trị tối thiểu 3 ký tự.');
      return false;
    }

    if (!passwordPlain || passwordPlain.trim().length < 6) {
      setAuthError('Mật khẩu quản trị tối thiểu 6 ký tự.');
      return false;
    }

    try {
      await api.createAccount({
        username: cleanUser,
        passwordPlain,
        displayName: cleanName,
        shortName: cleanShort,
        title: 'Quản trị viên hệ thống',
        department: 'Ban Quản trị',
        role: 'ADMIN',
        isSystemAdmin: true,
        createdBy: 'system',
      });

      setAdminExists(true);
      await login(cleanUser, passwordPlain);
      return true;
    } catch (err: any) {
      setAuthError(err.message || 'Khởi tạo tài khoản quản trị thất bại. Vui lòng thử lại.');
      return false;
    }
  };

  const resetAdminAccount = async (
    newPasswordPlain = 'admin123'
  ): Promise<{ success: boolean; message: string; username?: string }> => {
    try {
      const res = await api.resetAdminAccount(newPasswordPlain);
      setAdminExists(true);
      return {
        success: true,
        message: res.message,
        username: res.username,
      };
    } catch (err: any) {
      return {
        success: false,
        message: `Lỗi khi reset tài khoản Admin: ${err.message}`,
      };
    }
  };

  // Expose global reset commands on window object as requested
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as unknown as { __resetAdminAccount: typeof resetAdminAccount }).__resetAdminAccount = resetAdminAccount;
      (window as unknown as { resetAdmin: typeof resetAdminAccount }).resetAdmin = resetAdminAccount;
    }
  }, [resetAdminAccount]);

  const clearAuthError = () => setAuthError(null);

  const role: UserRole = currentAccount?.role || 'READ_ONLY';
  const isAdmin = role === 'ADMIN';
  const canEdit = role === 'ADMIN' || role === 'FULL_ACCESS';
  const canDelete = role === 'ADMIN' || role === 'FULL_ACCESS';
  const canAdd = role === 'ADMIN' || role === 'FULL_ACCESS' || role === 'ADD_ONLY';

  return (
    <AuthContext.Provider
      value={{
        currentAccount,
        loading,
        authError,
        adminExists,
        login,
        logout,
        changePassword,
        initAdminAccount,
        resetAdminAccount,
        role,
        isAdmin,
        canEdit,
        canDelete,
        canAdd,
        clearAuthError,
        refreshAdminStatus: checkAdminExists,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
