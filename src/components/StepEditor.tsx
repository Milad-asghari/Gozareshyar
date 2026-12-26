import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Wand2,
} from 'lucide-react';
import { ReportRecord, ReportSection } from '../types';
import { AudioRecorderBar } from './AudioRecorderBar';

interface StepEditorProps {
  report: ReportRecord;
  onChangeReport: (updater: (prev: ReportRecord) => ReportRecord) => void;
  onVoiceEditAudio: (blob: Blob) => Promise<void>;
  onVoiceEditText: (command: string) => Promise<void>;
  isEditingAi: boolean;
  lastEditSummary: { command: string; summary: string } | null;
  canUndo: boolean;
  onUndo: () => void;
  readOnly?: boolean;
  onProceedToReview: () => void;
}

export const StepEditor: React.FC<StepEditorProps> = ({
  report,
  onChangeReport,
  onVoiceEditAudio,
  onVoiceEditText,
  isEditingAi,
  lastEditSummary,
  canUndo,
  onUndo,
  readOnly = false,
  onProceedToReview,
}) => {
  const [commandText, setCommandText] = useState('');
  const [cmdBlob, setCmdBlob] = useState<Blob | null>(null);
  const [cmdUrl, setCmdUrl] = useState<string | null>(null);
  const [cmdName, setCmdName] = useState('');
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    return () => {
      if (cmdUrl) URL.revokeObjectURL(cmdUrl);
    };
  }, [cmdUrl]);

  const handleCmdAudioReady = (blob: Blob, name: string) => {
    if (cmdUrl) URL.revokeObjectURL(cmdUrl);
    setCmdBlob(blob);
    setCmdUrl(URL.createObjectURL(blob));
    setCmdName(name);
  };

  const clearCmdAudio = () => {
    if (cmdUrl) URL.revokeObjectURL(cmdUrl);
    setCmdBlob(null);
    setCmdUrl(null);
    setCmdName('');
  };

  const applyVoiceCommand = async () => {
    if (cmdBlob) {
      await onVoiceEditAudio(cmdBlob);
      clearCmdAudio();
    } else if (commandText.trim()) {
      await onVoiceEditText(commandText.trim());
      setCommandText('');
    }
  };

  const updateSection = (id: string, field: keyof ReportSection, value: string) => {
    onChangeReport((prev) => ({
      ...prev,
      sectionsFa: prev.sectionsFa.map((sec) =>
        sec.id === id ? { ...sec, [field]: value } : sec,
      ),
    }));
  };

  const addSection = () => {
    const newId = `sec_fa_${Date.now()}`;
    onChangeReport((prev) => ({
      ...prev,
      sectionsFa: [
        ...prev.sectionsFa,
        { id: newId, heading: 'بخش جدید', content: '' },
      ].slice(0, 20),
    }));
  };

  const removeSection = (id: string) => {
    onChangeReport((prev) => ({
      ...prev,
      sectionsFa: prev.sectionsFa.filter((sec) => sec.id !== id),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">۲. ویرایش دستی و صوتی گزارش</h2>
          <p className="text-sm text-slate-600 mt-1">
            متن بخش‌ها را مستقیماً ویرایش کنید یا با ضبط فرمان صوتی (یا متنی)، اصلاحات موردنظر را اعمال نمایید.
          </p>
        </div>
        <button
          type="button"
          onClick={onProceedToReview}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          <span>مرحله بعد: بررسی هوشمند</span>
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Voice Editing Toolbar */}
      {!readOnly && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Wand2 className="w-4 h-4 text-teal-700" />
              <span>ویرایش صوتی و فرمانی</span>
            </div>
            {canUndo && (
              <button
                type="button"
                onClick={onUndo}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازگردانی آخرین تغییر</span>
              </button>
            )}
          </div>

          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
            <AudioRecorderBar
              compact
              allowUpload={false}
              recordLabel="فرمان صوتی"
              audioBlob={cmdBlob}
              audioUrl={cmdUrl}
              audioName={cmdName}
              onAudioReady={handleCmdAudioReady}
              onClear={clearCmdAudio}
              disabled={isEditingAi}
            />

            <input
              type="text"
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && commandText.trim() && !isEditingAi) {
                  e.preventDefault();
                  void applyVoiceCommand();
                }
              }}
              disabled={isEditingAi || Boolean(cmdBlob)}
              placeholder="یا فرمان ویرایش بنویسید... مثلاً: بخش جمع‌بندی را رسمی‌تر و خلاصه‌تر کن"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none disabled:opacity-60"
            />

            <button
              type="button"
              disabled={isEditingAi || (!cmdBlob && !commandText.trim())}
              onClick={applyVoiceCommand}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {isEditingAi && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>اعمال تغییر</span>
            </button>
          </div>

          {lastEditSummary && (
            <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
              <span className="font-medium text-teal-800">آخرین فرمان:</span>
              <span className="truncate">«{lastEditSummary.command}»</span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="text-slate-700">{lastEditSummary.summary}</span>
            </div>
          )}
        </div>
      )}

      {/* Main Editable Document */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        <div className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="report-title-fa" className="block text-xs font-medium text-slate-500">
              عنوان گزارش
            </label>
            <input
              id="report-title-fa"
              type="text"
              readOnly={readOnly}
              value={report.titleFa}
              onChange={(e) =>
                onChangeReport((prev) => ({ ...prev, titleFa: e.target.value }))
              }
              placeholder="عنوان رسمی گزارش..."
              className="w-full text-lg font-semibold text-slate-900 bg-transparent border border-slate-200 rounded-lg px-3.5 py-2 focus:border-teal-600 focus:outline-none read-only:bg-slate-50"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-summary-fa" className="block text-xs font-medium text-slate-500">
              خلاصه اجرایی
            </label>
            <textarea
              id="report-summary-fa"
              rows={3}
              readOnly={readOnly}
              value={report.summaryFa}
              onChange={(e) =>
                onChangeReport((prev) => ({ ...prev, summaryFa: e.target.value }))
              }
              placeholder="خلاصه کوتاه و کلیدی گزارش..."
              className="w-full text-sm text-slate-800 leading-relaxed bg-transparent border border-slate-200 rounded-lg px-3.5 py-2 focus:border-teal-600 focus:outline-none read-only:bg-slate-50"
            />
          </div>

          {report.detectedTerms.length > 0 && (
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium text-slate-600">واژگان تخصصی شناسایی‌شده:</span>
              <span>{report.detectedTerms.join(' · ')}</span>
            </div>
          )}
        </div>

        {/* Editable Sections */}
        <div className="p-5 sm:p-6 space-y-6">
          {report.sectionsFa.map((sec, idx) => (
            <div key={sec.id} className="space-y-2">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono tabular-nums text-slate-400 w-6 shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <input
                  type="text"
                  readOnly={readOnly}
                  value={sec.heading}
                  onChange={(e) => updateSection(sec.id, 'heading', e.target.value)}
                  className="flex-1 text-sm font-semibold text-slate-900 border-b border-transparent hover:border-slate-200 focus:border-teal-600 focus:outline-none py-1 bg-transparent"
                  placeholder="عنوان بخش"
                />
                {!readOnly && report.sectionsFa.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeSection(sec.id)}
                    className="p-1.5 text-slate-400 hover:text-red-700 transition-colors"
                    title="حذف بخش"
                    aria-label="حذف بخش"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                readOnly={readOnly}
                value={sec.content}
                onChange={(e) => updateSection(sec.id, 'content', e.target.value)}
                className="w-full text-sm text-slate-800 leading-relaxed border border-slate-200 rounded-lg px-3.5 py-2.5 focus:border-teal-600 focus:outline-none read-only:bg-slate-50"
                placeholder="محتوای این بخش..."
              />
            </div>
          ))}

          {!readOnly && report.sectionsFa.length < 20 && (
            <button
              type="button"
              onClick={addSection}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-dashed border-slate-300 rounded-lg hover:border-teal-600 hover:text-teal-700 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن بخش جدید</span>
            </button>
          )}
        </div>

        {/* Collapsible Raw Transcript */}
        {report.transcript && (
          <div className="px-5 sm:px-6 py-4 bg-slate-50/50 rounded-b-xl">
            <button
              type="button"
              onClick={() => setShowTranscript((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <span>متن خام پیاده‌سازی‌شده از صدا (مرجع)</span>
              {showTranscript ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {showTranscript && (
              <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                {report.transcript}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
