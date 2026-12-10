import React, { useEffect, useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import {
  ACTION_LABELS,
  ActivityAction,
  ActivityModule,
  MODULE_LABELS,
} from '../types/models';
import { PaginationBar, PageSizeOption, paginateSlice } from '../components/PaginationBar';

export const ActivityLogView: React.FC = () => {
  const { activityLogs } = useWorkspace();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<'ALL' | ActivityModule>('ALL');
  const [actionFilter, setActionFilter] = useState<'ALL' | ActivityAction>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(50);

  useEffect(() => {
    setPage(1);
  }, [search, moduleFilter, actionFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activityLogs.filter((log) => {
      if (moduleFilter !== 'ALL' && log.module !== moduleFilter) return false;
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        log.summary.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.companyName.toLowerCase().includes(q)
      );
    });
  }, [activityLogs, search, moduleFilter, actionFilter]);

  const pagedLogs = useMemo(
    () => paginateSlice(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nội dung nhật ký, nhân viên, công ty..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as typeof moduleFilter)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Phân hệ: Tất cả</option>
            {(Object.keys(MODULE_LABELS) as ActivityModule[]).map((m) => (
              <option key={m} value={m}>
                {MODULE_LABELS[m]}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as typeof actionFilter)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Thao tác: Tất cả</option>
            {(Object.keys(ACTION_LABELS) as ActivityAction[]).map((a) => (
              <option key={a} value={a}>
                {ACTION_LABELS[a]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 text-sm text-slate-600">
          <History className="w-4 h-4" />
          <span className="tabular-nums font-semibold">{filtered.length}</span> bản ghi bất biến
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-base text-slate-500">
            Chưa có nhật ký lưu trữ nào phù hợp bộ lọc.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-bold w-44">Thời gian</th>
                  <th className="px-4 py-3 font-bold w-36">Nhân viên</th>
                  <th className="px-4 py-3 font-bold w-36">Phân hệ</th>
                  <th className="px-4 py-3 font-bold w-32">Hành động</th>
                  <th className="px-4 py-3 font-bold w-48">Đơn vị liên quan</th>
                  <th className="px-4 py-3 font-bold">Chi tiết thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagedLogs.map((log, idx) => (
                  <tr
                    key={log.id}
                    className={
                      idx % 2 === 1
                        ? 'bg-slate-50/70 hover:bg-slate-100/70'
                        : 'bg-white hover:bg-slate-50/70'
                    }
                  >
                    <td className="px-4 py-2.5 tabular-nums text-slate-600 whitespace-nowrap">
                      {log.createdAt?.toDate
                        ? log.createdAt.toDate().toLocaleString('vi-VN')
                        : 'Đang đồng bộ...'}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                      {log.actorName}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                      {MODULE_LABELS[log.module]}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          log.action === 'XOA'
                            ? 'text-red-600'
                            : log.action === 'THEM'
                            ? 'text-emerald-700'
                            : log.action === 'TRICH_XUAT'
                            ? 'text-blue-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {ACTION_LABELS[log.action]}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {log.companyName || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar
          totalItems={filtered.length}
          currentPage={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="bản ghi"
        />
      </div>
    </div>
  );
};
