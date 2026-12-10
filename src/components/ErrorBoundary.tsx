import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  detail: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '', detail: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = 'Đã xảy ra lỗi trong quá trình xử lý dữ liệu.';
    let detail = error.message;

    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType) {
        if (String(parsed.error).includes('insufficient permissions')) {
          message = 'Tài khoản của bạn không có quyền thực hiện thao tác này.';
        } else if (String(parsed.error).includes('Quota exceeded')) {
          message = 'Hệ thống cơ sở dữ liệu đã chạm hạn mức sử dụng miễn phí trong ngày.';
        }
        detail = `Thao tác: ${parsed.operationType} · Đường dẫn: ${parsed.path || 'N/A'}`;
      }
    } catch {
      // Plain error
    }

    return { hasError: true, message, detail };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-red-50 text-red-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900">
                  Có lỗi xảy ra
                </h2>
                <p className="text-sm text-slate-600">{this.state.message}</p>
                {this.state.detail && (
                  <p className="text-xs font-mono text-slate-500 bg-slate-50 border border-slate-200 rounded-md p-2.5 mt-2 break-all">
                    {this.state.detail}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Tải lại ứng dụng
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
