import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Languages,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { BilingualViewMode, ReportRecord } from '../types';
import {
  buildMarkdownExport,
  formatEnglishDate,
  formatPersianDate,
  getStatusLabelFa,
} from '../lib/format';

interface StepBilingualExportProps {
  report: ReportRecord;
  isTranslating: boolean;
  isFinalizing: boolean;
  onGenerateBilingual: () => Promise<void>;
  onChangeReport: (updater: (prev: ReportRecord) => ReportRecord) => void;
  onFinalize: () => Promise<void>;
  canFinalize: boolean;
}

export const StepBilingualExport: React.FC<StepBilingualExportProps> = ({
  report,
  isTranslating,
  isFinalizing,
  onGenerateBilingual,
  onChangeReport,
  onFinalize,
  canFinalize,
}) => {
  const [viewMode, setViewMode] = useState<BilingualViewMode>('both');
  const [copied, setCopied] = useState(false);
  const [editEnglish, setEditEnglish] = useState(false);

  const hasEnglish = Boolean(report.titleEn && report.sectionsEn.length > 0);
  const isFinalized = report.status === 'finalized';

  const handleCopy = async () => {
    const md = buildMarkdownExport(report, viewMode);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored if blocked by browser policy
    }
  };

  const handleDownloadMd = () => {
    const md = buildMarkdownExport(report, viewMode);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.referenceCode || 'report'}-${viewMode}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">۴. خروجی و چاپ دوزبانه (فارسی و انگلیسی)</h2>
          <p className="text-sm text-slate-600 mt-1">
            نسخه نهایی گزارش را به دو زبان فارسی و انگلیسی تولید، بررسی و با قالب استاندارد A4 چاپ یا PDF ذخیره کنید.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isFinalized && (
            <button
              type="button"
              disabled={isTranslating}
              onClick={onGenerateBilingual}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {isTranslating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : hasEnglish ? (
                <RefreshCw className="w-4 h-4" />
              ) : (
                <Languages className="w-4 h-4" />
              )}
              <span>{hasEnglish ? 'به‌روزرسانی ترجمه انگلیسی' : 'تولید نسخه انگلیسی'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>چاپ / ذخیره PDF</span>
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              { id: 'both', label: 'دوزبانه کنار هم' },
              { id: 'fa', label: 'فارسی' },
              { id: 'en', label: 'English' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setViewMode(mode.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === mode.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasEnglish && !isFinalized && viewMode !== 'fa' && (
            <button
              type="button"
              onClick={() => setEditEnglish((prev) => !prev)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              {editEnglish ? 'اتمام ویرایش انگلیسی' : 'ویرایش ترجمه انگلیسی'}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'کپی شد' : 'کپی متن'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>دانلود Markdown</span>
          </button>
          {!isFinalized && canFinalize && (
            <button
              type="button"
              disabled={isFinalizing}
              onClick={onFinalize}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {isFinalizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>تایید نهایی و ثبت</span>
            </button>
          )}
        </div>
      </div>

      {/* Printable Bilingual A4 Sheet */}
      <div className="print-only-root bg-white border border-slate-200 rounded-xl p-6 sm:p-10 space-y-8">
        {/* Document Header */}
        <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-500">
              گزارش‌یار · {report.templateName} · {getStatusLabelFa(report.status)}
            </div>
            <div className="text-sm font-mono tabular-nums text-slate-700">
              {report.referenceCode}
            </div>
          </div>
          <div className="text-xs text-slate-500 sm:text-left tabular-nums space-y-0.5">
            <div>تاریخ: {formatPersianDate(report.updatedAtMs || Date.now())}</div>
            <div dir="ltr" className="font-en">
              Date: {formatEnglishDate(report.updatedAtMs || Date.now())}
            </div>
          </div>
        </div>

        {/* Body Layout */}
        <div
          className={
            viewMode === 'both'
              ? 'grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10'
              : 'max-w-3xl mx-auto space-y-6'
          }
        >
          {/* Persian Column */}
          {(viewMode === 'fa' || viewMode === 'both') && (
            <article dir="rtl" className="space-y-5 text-right min-w-0">
              <div className="space-y-2 border-b border-slate-100 pb-4">
                <h1 className="text-2xl font-bold text-slate-900 leading-snug">
                  {report.titleFa || 'گزارش بدون عنوان'}
                </h1>
                {report.summaryFa && (
                  <p className="text-sm text-slate-700 leading-relaxed">{report.summaryFa}</p>
                )}
              </div>

              <div className="space-y-5">
                {report.sectionsFa.map((sec, idx) => (
                  <section key={sec.id} className="print-avoid-break space-y-1.5">
                    <h2 className="text-sm font-bold text-slate-900">
                      {idx + 1}. {sec.heading}
                    </h2>
                    <p className="text-sm text-slate-800 leading-7 whitespace-pre-wrap">
                      {sec.content}
                    </p>
                  </section>
                ))}
              </div>
            </article>
          )}

          {/* English Column */}
          {(viewMode === 'en' || viewMode === 'both') && (
            <article
              dir="ltr"
              className={`font-en space-y-5 text-left min-w-0 ${
                viewMode === 'both' ? 'lg:border-r lg:border-slate-200 lg:pr-8 border-t lg:border-t-0 pt-6 lg:pt-0' : ''
              }`}
            >
              {!hasEnglish ? (
                <div className="no-print h-full min-h-[220px] flex flex-col items-center justify-center text-center border border-dashed border-slate-300 rounded-xl p-6 gap-3">
                  <Languages className="w-6 h-6 text-slate-400" />
                  <p className="text-sm text-slate-600 font-sans" dir="rtl">
                    نسخه انگلیسی هنوز تولید نشده است. روی «تولید نسخه انگلیسی» کلیک کنید.
                  </p>
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={onGenerateBilingual}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 font-sans"
                    dir="rtl"
                  >
                    {isTranslating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>تولید نسخه انگلیسی</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-2 border-b border-slate-100 pb-4">
                    {editEnglish ? (
                      <>
                        <input
                          type="text"
                          value={report.titleEn}
                          onChange={(e) =>
                            onChangeReport((prev) => ({ ...prev, titleEn: e.target.value }))
                          }
                          className="w-full text-xl font-bold text-slate-900 border border-slate-300 rounded-lg px-3 py-1.5"
                        />
                        <textarea
                          rows={3}
                          value={report.summaryEn}
                          onChange={(e) =>
                            onChangeReport((prev) => ({ ...prev, summaryEn: e.target.value }))
                          }
                          className="w-full text-sm text-slate-700 border border-slate-300 rounded-lg px-3 py-1.5"
                        />
                      </>
                    ) : (
                      <>
                        <h1 className="text-2xl font-bold text-slate-900 leading-snug">
                          {report.titleEn}
                        </h1>
                        {report.summaryEn && (
                          <p className="text-sm text-slate-700 leading-relaxed">
                            {report.summaryEn}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div className="space-y-5">
                    {report.sectionsEn.map((sec, idx) => (
                      <section key={sec.id} className="print-avoid-break space-y-1.5">
                        {editEnglish ? (
                          <>
                            <input
                              type="text"
                              value={sec.heading}
                              onChange={(e) =>
                                onChangeReport((prev) => ({
                                  ...prev,
                                  sectionsEn: prev.sectionsEn.map((s) =>
                                    s.id === sec.id ? { ...s, heading: e.target.value } : s,
                                  ),
                                }))
                              }
                              className="w-full text-sm font-bold text-slate-900 border border-slate-200 rounded px-2.5 py-1"
                            />
                            <textarea
                              rows={4}
                              value={sec.content}
                              onChange={(e) =>
                                onChangeReport((prev) => ({
                                  ...prev,
                                  sectionsEn: prev.sectionsEn.map((s) =>
                                    s.id === sec.id ? { ...s, content: e.target.value } : s,
                                  ),
                                }))
                              }
                              className="w-full text-sm text-slate-800 border border-slate-200 rounded px-2.5 py-1.5"
                            />
                          </>
                        ) : (
                          <>
                            <h2 className="text-sm font-bold text-slate-900">
                              {idx + 1}. {sec.heading}
                            </h2>
                            <p className="text-sm text-slate-800 leading-6 whitespace-pre-wrap">
                              {sec.content}
                            </p>
                          </>
                        )}
                      </section>
                    ))}
                  </div>
                </>
              )}
            </article>
          )}
        </div>
      </div>
    </div>
  );
};
