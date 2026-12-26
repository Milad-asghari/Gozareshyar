import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckSquare,
  Lightbulb,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { ReportRecord, ReviewCategory, ReviewItem } from '../types';

interface StepReviewProps {
  report: ReportRecord;
  isReviewing: boolean;
  isApplyingItem: string | null;
  onRunReview: () => Promise<void>;
  onToggleResolved: (itemId: string) => void;
  onApplySuggestion: (item: ReviewItem) => Promise<void>;
  readOnly?: boolean;
  onProceedToExport: () => void;
}

function getCategoryLabel(category: ReviewCategory): string {
  switch (category) {
    case 'missing':
      return 'مورد جاافتاده';
    case 'reminder':
      return 'یادآوری مهم';
    default:
      return 'پیشنهاد تکمیلی';
  }
}

function getCategoryIcon(category: ReviewCategory) {
  switch (category) {
    case 'missing':
      return <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />;
    case 'reminder':
      return <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />;
    default:
      return <Lightbulb className="w-4 h-4 text-slate-600 shrink-0" />;
  }
}

function getPriorityLabel(priority: ReviewItem['priority']): string {
  switch (priority) {
    case 'high':
      return 'اولویت بالا';
    case 'medium':
      return 'اولویت متوسط';
    default:
      return 'اولویت کم';
  }
}

export const StepReview: React.FC<StepReviewProps> = ({
  report,
  isReviewing,
  isApplyingItem,
  onRunReview,
  onToggleResolved,
  onApplySuggestion,
  readOnly = false,
  onProceedToExport,
}) => {
  const [filter, setFilter] = useState<'all' | ReviewCategory>('all');

  const items = report.reviewItems || [];
  const filtered = filter === 'all' ? items : items.filter((i) => i.category === filter);
  const resolvedCount = items.filter((i) => i.resolved).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">۳. بررسی و یادآوری هوشمند</h2>
          <p className="text-sm text-slate-600 mt-1">
            گزارش ویرایش‌شده را برای شناسایی موارد جاافتاده، یادآوری نکات مهم و پیشنهادهای تکمیلی بازبینی کنید.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {!readOnly && (
            <button
              type="button"
              disabled={isReviewing || report.sectionsFa.length === 0}
              onClick={onRunReview}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {isReviewing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{items.length > 0 ? 'بازبینی مجدد' : 'شروع بررسی هوشمند'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onProceedToExport}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            <span>مرحله بعد: خروجی دوزبانه</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-teal-700 mx-auto">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-sm font-semibold text-slate-900">
              هنوز بررسی هوشمندی روی این نسخه اجرا نشده است
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              با کلیک روی دکمه زیر، گزارش با متن خام و الزامات قالب مقایسه شده و نکات جاافتاده یا یادآوری‌های مهم استخراج می‌شوند.
            </p>
          </div>
          {!readOnly && (
            <button
              type="button"
              disabled={isReviewing || report.sectionsFa.length === 0}
              onClick={onRunReview}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors"
            >
              {isReviewing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>شروع بررسی هوشمند</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Summary header */}
          <div className="p-5 sm:p-6 border-b border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">جمع‌بندی بازبینی</h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {resolvedCount} از {items.length} مورد بررسی شده
              </span>
            </div>
            {report.reviewSummary && (
              <p className="text-sm text-slate-700 leading-relaxed">{report.reviewSummary}</p>
            )}

            {/* Interactive filter tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start w-fit flex-wrap">
              {(
                [
                  { id: 'all', label: `همه (${items.length})` },
                  {
                    id: 'missing',
                    label: `جاافتاده (${items.filter((i) => i.category === 'missing').length})`,
                  },
                  {
                    id: 'reminder',
                    label: `یادآوری (${items.filter((i) => i.category === 'reminder').length})`,
                  },
                  {
                    id: 'suggestion',
                    label: `پیشنهاد (${items.filter((i) => i.category === 'suggestion').length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    filter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Flat rows separated by hairlines */}
          <div className="divide-y divide-slate-100">
            {filtered.map((item) => {
              const applying = isApplyingItem === item.id;
              return (
                <div
                  key={item.id}
                  className={`p-5 sm:p-6 transition-colors ${item.resolved ? 'bg-slate-50/60' : 'bg-white'}`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => onToggleResolved(item.id)}
                      className="mt-0.5 text-slate-500 hover:text-teal-700 disabled:opacity-50 shrink-0"
                      aria-label={item.resolved ? 'لغو علامت بررسی‌شده' : 'علامت‌گذاری به‌عنوان بررسی‌شده'}
                    >
                      {item.resolved ? (
                        <CheckSquare className="w-5 h-5 text-teal-700" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {getCategoryIcon(item.category)}
                        <h4
                          className={`text-sm font-semibold ${
                            item.resolved ? 'text-slate-500 line-through' : 'text-slate-900'
                          }`}
                        >
                          {item.title}
                        </h4>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span className="text-xs text-slate-500">
                          {getCategoryLabel(item.category)}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                        <span
                          className={`text-xs font-medium ${
                            item.priority === 'high'
                              ? 'text-amber-700'
                              : item.priority === 'medium'
                                ? 'text-slate-600'
                                : 'text-slate-500'
                          }`}
                        >
                          {getPriorityLabel(item.priority)}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">{item.detail}</p>

                      {item.suggestedAddition && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs text-slate-600 bg-slate-50 rounded-lg px-3.5 py-2.5">
                          <span className="leading-relaxed">
                            <strong className="font-medium text-slate-800">پیشنهاد درج: </strong>
                            {item.suggestedAddition}
                          </span>
                          {!readOnly && !item.resolved && (
                            <button
                              type="button"
                              disabled={Boolean(isApplyingItem)}
                              onClick={() => onApplySuggestion(item)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:border-teal-600 hover:text-teal-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              {applying ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>اعمال در گزارش</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
