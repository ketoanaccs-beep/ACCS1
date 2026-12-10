import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type PageSizeOption = 50 | 100 | 200 | 500 | 'ALL';

interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: PageSizeOption;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  itemLabel?: string;
}

const PAGE_SIZE_OPTIONS: { value: PageSizeOption; label: string }[] = [
  { value: 50, label: '50 dòng' },
  { value: 100, label: '100 dòng' },
  { value: 200, label: '200 dòng' },
  { value: 500, label: '500 dòng' },
  { value: 'ALL', label: 'Tất cả' },
];

export const PaginationBar: React.FC<PaginationBarProps> = ({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'dòng',
}) => {
  const effectiveSize = pageSize === 'ALL' ? Math.max(totalItems, 1) : pageSize;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(totalItems / effectiveSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * effectiveSize + 1;
  const endIdx = pageSize === 'ALL' ? totalItems : Math.min(totalItems, safePage * effectiveSize);

  return (
    <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-slate-700">
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          Hiển thị <strong>{startIdx}</strong>–<strong>{endIdx}</strong> / <strong>{totalItems}</strong> {itemLabel}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">Số dòng:</span>
          <select
            value={String(pageSize)}
            onChange={(e) => {
              const v = e.target.value;
              onPageSizeChange(v === 'ALL' ? 'ALL' : (Number(v) as PageSizeOption));
              onPageChange(1);
            }}
            className="px-2.5 py-1 text-sm font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {pageSize !== 'ALL' && totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium"
          >
            <ChevronLeft className="w-4 h-4" />
            Trước
          </button>
          <span className="px-2.5 py-1 text-sm tabular-nums font-semibold text-slate-800">
            Trang {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium"
          >
            Sau
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export function paginateSlice<T>(items: T[], currentPage: number, pageSize: PageSizeOption): T[] {
  if (pageSize === 'ALL') return items;
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (safePage - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
