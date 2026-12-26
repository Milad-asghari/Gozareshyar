import React, { useMemo, useState } from 'react';
import {
  FileText,
  FolderOpen,
  LogIn,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { ReportRecord, ReportStatus } from '../types';
import {
  formatPersianDate,
  getStatusColorClass,
  getStatusLabelFa,
} from '../lib/format';

interface HistoryPanelProps {
  isAuthenticated: boolean;
  reports: ReportRecord[];
  isLoading: boolean;
  onSignIn: () => void;
  onNewReport: () => void;
  onOpenReport: (report: ReportRecord, jumpToExport?: boolean) => void;
  onDeleteReport: (reportId: string) => Promise<void>;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  isAuthenticated,
  reports,
  isLoading,
  onSignIn,
  onNewReport,
  onOpenReport,
  onDeleteReport,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.titleFa.toLowerCase().includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.templateName.toLowerCase().includes(q) ||
        r.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [reports, search, statusFilter]);

  if (!isAuthenticated) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4 max-w-xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-teal-700 mx-auto">
          <FolderOpen className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-slate-900">تاریخچه و آرشیو ابری گزارش‌ها</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            برای ذخیره دائمی، جستجو و مشاهده گزارش‌های قبلی در حساب کاربری خود، با Google وارد شوید.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors"
        >
          <LogIn className="w-4 h-4" />
          <span>ورود با حساب Google</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">تاریخچه و آرشیو گزارش‌ها</h2>
          <p className="text-sm text-slate-600 mt-1">
            تمامی گزارش‌های ذخیره‌شده در پایگاه‌داده با قابلیت جستجو، بازبینی مجدد و چاپ دوزبانه.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewReport}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>گزارش جدید</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو بر اساس عنوان، کد مرجع یا قالب..."
            className="w-full pr-9 pl-3 py-2 text-sm rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start flex-wrap">
          {(
            [
              { id: 'all', label: 'همه' },
              { id: 'draft', label: 'پیش‌نویس' },
              { id: 'reviewed', label: 'بازبینی‌شده' },
              { id: 'finalized', label: 'نهایی' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {isLoading ? (
          <div className="divide-y divide-slate-100 p-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <FileText className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-800">
              {reports.length === 0
                ? 'هنوز گزارشی در تاریخچه ثبت نشده است.'
                : 'گزارشی با فیلترهای فعلی پیدا نشد.'}
            </p>
            {reports.length === 0 && (
              <button
                type="button"
                onClick={onNewReport}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت اولین گزارش</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">عنوان گزارش</th>
                  <th className="py-3 px-4 whitespace-nowrap">کد مرجع</th>
                  <th className="py-3 px-4 whitespace-nowrap">قالب</th>
                  <th className="py-3 px-4 whitespace-nowrap">وضعیت</th>
                  <th className="py-3 px-4 whitespace-nowrap">زبان</th>
                  <th className="py-3 px-4 whitespace-nowrap">آخرین تغییر</th>
                  <th className="py-3 px-4 whitespace-nowrap text-left">اقدامات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenReport(item, false)}
                        className="font-medium text-slate-900 hover:text-teal-700 text-right max-w-xs truncate block"
                      >
                        {item.titleFa || 'گزارش بدون عنوان'}
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {item.referenceCode}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {item.templateName}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-xs font-medium ${getStatusColorClass(item.status)}`}>
                        {getStatusLabelFa(item.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap font-en">
                      {item.titleEn ? 'FA + EN' : 'FA'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatPersianDate(item.updatedAtMs)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-left">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenReport(item, false)}
                          className="text-xs font-medium text-teal-700 hover:text-teal-800 px-2 py-1"
                        >
                          باز کردن
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenReport(item, true)}
                          className="p-1.5 text-slate-500 hover:text-slate-900"
                          title="مشاهده و چاپ"
                          aria-label="مشاهده و چاپ"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={async () => {
                            setDeletingId(item.id);
                            try {
                              await onDeleteReport(item.id);
                            } finally {
                              setDeletingId(null);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-700 disabled:opacity-40"
                          title="حذف گزارش"
                          aria-label="حذف گزارش"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
