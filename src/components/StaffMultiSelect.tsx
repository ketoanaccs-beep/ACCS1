import React from 'react';
import { StaffMember } from '../types/models';

interface StaffAssignmentFieldsProps {
  staff: StaffMember[];
  responsibleName: string;
  performerNames: string[];
  onChangeResponsible: (name: string) => void;
  onChangePerformers: (names: string[]) => void;
  disabled?: boolean;
  responsibleLabel?: string;
  performerLabel?: string;
  compact?: boolean;
}

export const StaffAssignmentFields: React.FC<StaffAssignmentFieldsProps> = ({
  staff,
  responsibleName,
  performerNames,
  onChangeResponsible,
  onChangePerformers,
  disabled = false,
  responsibleLabel = 'Người phụ trách chính',
  performerLabel = 'Người thực hiện (có thể chọn nhiều nhân viên)',
  compact = false,
}) => {
  const activeStaff = staff.filter((s) => s.active !== false);

  const togglePerformer = (shortName: string) => {
    if (disabled) return;
    if (performerNames.includes(shortName)) {
      onChangePerformers(performerNames.filter((n) => n !== shortName));
    } else {
      onChangePerformers([...performerNames, shortName]);
    }
  };

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      <div>
        <label className="block text-sm font-semibold text-slate-700 mb-1">
          {responsibleLabel}
        </label>
        <select
          disabled={disabled}
          value={responsibleName}
          onChange={(e) => onChangeResponsible(e.target.value)}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm text-slate-900"
        >
          <option value="">-- Chưa chọn người phụ trách --</option>
          {activeStaff.map((s) => (
            <option key={s.id} value={s.shortName}>
              {s.shortName} — {s.displayName}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-sm font-semibold text-slate-700">
            {performerLabel}
          </label>
          {performerNames.length > 0 && !disabled && (
            <button
              type="button"
              onClick={() => onChangePerformers([])}
              className="text-xs text-slate-500 hover:text-red-600"
            >
              Bỏ chọn hết ({performerNames.length})
            </button>
          )}
        </div>
        {activeStaff.length === 0 ? (
          <div className="text-sm text-slate-400 italic">Chưa có danh sách nhân sự</div>
        ) : (
          <div className="flex flex-wrap gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/70 max-h-36 overflow-y-auto">
            {activeStaff.map((s) => {
              const checked = performerNames.includes(s.shortName);
              return (
                <label
                  key={s.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-sm cursor-pointer transition-colors ${
                    checked
                      ? 'bg-blue-700 text-white border-blue-800 font-semibold'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  } ${disabled ? 'opacity-60 cursor-default' : ''}`}
                >
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={checked}
                    onChange={() => togglePerformer(s.shortName)}
                    className="sr-only"
                  />
                  <span>{s.shortName}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
