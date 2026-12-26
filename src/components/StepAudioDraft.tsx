import React, { useEffect, useState } from 'react';
import { ArrowLeft, FileAudio, FileText, Loader2, SlidersHorizontal } from 'lucide-react';
import { ReportTemplate } from '../types';
import { AudioRecorderBar } from './AudioRecorderBar';

interface StepAudioDraftProps {
  templates: ReportTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onGenerateFromAudio: (blob: Blob, extraInstructions: string) => Promise<void>;
  onGenerateFromText: (textNotes: string, extraInstructions: string) => Promise<void>;
  isGenerating: boolean;
  disabled?: boolean;
  hasExistingDraft: boolean;
  onGoToEditor: () => void;
}

export const StepAudioDraft: React.FC<StepAudioDraftProps> = ({
  templates,
  selectedTemplateId,
  onSelectTemplate,
  onGenerateFromAudio,
  onGenerateFromText,
  isGenerating,
  disabled = false,
  hasExistingDraft,
  onGoToEditor,
}) => {
  const [inputMode, setInputMode] = useState<'audio' | 'text'>('audio');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState('');
  const [textNotes, setTextNotes] = useState('');
  const [extraInstructions, setExtraInstructions] = useState('');
  const [showPromptDetails, setShowPromptDetails] = useState(false);

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) || templates[0];

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleAudioReady = (blob: Blob, name: string) => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(blob);
    setAudioUrl(URL.createObjectURL(blob));
    setAudioName(name);
  };

  const handleClearAudio = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setAudioName('');
  };

  const handleSubmit = async () => {
    if (inputMode === 'audio' && audioBlob) {
      await onGenerateFromAudio(audioBlob, extraInstructions);
    } else if (inputMode === 'text' && textNotes.trim()) {
      await onGenerateFromText(textNotes.trim(), extraInstructions);
    }
  };

  const canSubmit =
    !disabled &&
    !isGenerating &&
    ((inputMode === 'audio' && Boolean(audioBlob)) ||
      (inputMode === 'text' && textNotes.trim().length > 10));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">۱. تولید پیش‌نویس گزارش از صدا</h2>
          <p className="text-sm text-slate-600 mt-1">
            قالب تخصصی را انتخاب کنید، صدای گزارش را ضبط یا آپلود نمایید تا متن پیاده‌سازی و گزارش ساختارمند فارسی تولید شود.
          </p>
        </div>
        {hasExistingDraft && (
          <button
            type="button"
            onClick={onGoToEditor}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
          >
            <span>ادامه ویرایش پیش‌نویس فعلی</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Template Selection Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-slate-800">انتخاب قالب و واژگان تخصصی</span>
          <button
            type="button"
            onClick={() => setShowPromptDetails((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{showPromptDetails ? 'بستن جزئیات پرامپت' : 'مشاهده پرامپت قالب'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {templates.map((tpl) => {
            const active = tpl.id === selectedTemplate?.id;
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={disabled}
                onClick={() => onSelectTemplate(tpl.id)}
                className={`text-right p-4 rounded-xl border transition-colors ${
                  active
                    ? 'bg-teal-50/60 border-teal-600 text-slate-900'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
                }`}
              >
                <div className="text-xs text-slate-500 mb-1">{tpl.domain}</div>
                <div className="text-sm font-semibold text-slate-900 truncate">{tpl.name}</div>
                {tpl.description && (
                  <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
                    {tpl.description}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        {showPromptDetails && selectedTemplate && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-500 mb-1">دستورالعمل نگارش (پرامپت سیستم)</div>
              <p className="text-slate-700 leading-relaxed">{selectedTemplate.promptInstructions}</p>
            </div>
            <div className="border-t border-slate-100 pt-3 flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <div className="text-xs font-medium text-slate-500 mb-1">بخش‌های پیشنهادی</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedTemplate.suggestedSections.join(' · ')}
                </p>
              </div>
              <div className="flex-1">
                <div className="text-xs font-medium text-slate-500 mb-1">واژگان کلیدی</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedTemplate.vocabulary.join(' · ')}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Audio / Text Input Surface */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setInputMode('audio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'audio'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileAudio className="w-3.5 h-3.5" />
              <span>ضبط یا آپلود صدا</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                inputMode === 'text'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>ورود یادداشت متنی</span>
            </button>
          </div>
          <span className="text-xs text-slate-500">
            قالب فعال: <strong className="font-medium text-slate-800">{selectedTemplate?.name}</strong>
          </span>
        </div>

        {inputMode === 'audio' ? (
          <AudioRecorderBar
            audioBlob={audioBlob}
            audioUrl={audioUrl}
            audioName={audioName}
            onAudioReady={handleAudioReady}
            onClear={handleClearAudio}
            disabled={isGenerating || disabled}
          />
        ) : (
          <div className="space-y-2">
            <label htmlFor="text-notes-input" className="block text-sm font-medium text-slate-800">
              متن خام یا یادداشت‌های پراکنده گزارش
            </label>
            <textarea
              id="text-notes-input"
              rows={6}
              value={textNotes}
              onChange={(e) => setTextNotes(e.target.value)}
              disabled={isGenerating || disabled}
              placeholder="مثال: امروز بازدید از پمپ شماره ۳ سالن تاسیسات انجام شد. لرزش محور اصلی بالا بود و دمای بلبرینگ به ۷۸ درجه رسید. قرار شد تا پنج‌شنبه بلبرینگ SKF تعویض و تست بالانس مجدد انجام شود..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 leading-relaxed focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="extra-instructions" className="block text-xs font-medium text-slate-600">
            نکته یا اصطلاح تخصصی اضافه برای این گزارش (اختیاری)
          </label>
          <input
            id="extra-instructions"
            type="text"
            value={extraInstructions}
            onChange={(e) => setExtraInstructions(e.target.value)}
            disabled={isGenerating || disabled}
            placeholder="مثال: لحن بسیار رسمی باشد، نام دستگاه Siemens Magnetom Vida حفظ شود..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-500">
            {isGenerating
              ? 'در حال پیاده‌سازی صوت و نگارش ساختارمند فارسی...'
              : 'خروجی به‌صورت پیش‌نویس قابل ویرایش دستی و صوتی تولید می‌شود.'}
          </p>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{inputMode === 'audio' ? 'تبدیل صدا و نگارش گزارش' : 'نگارش گزارش ساختارمند'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
