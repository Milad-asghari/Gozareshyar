import React, { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { ReportTemplate } from '../types';

interface TemplatesPanelProps {
  templates: ReportTemplate[];
  isAuthenticated: boolean;
  onSignIn: () => void;
  onSaveTemplate: (template: ReportTemplate) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onUseTemplate: (templateId: string) => void;
}

export const TemplatesPanel: React.FC<TemplatesPanelProps> = ({
  templates,
  isAuthenticated,
  onSignIn,
  onSaveTemplate,
  onDeleteTemplate,
  onUseTemplate,
}) => {
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [promptInstructions, setPromptInstructions] = useState('');
  const [vocabInput, setVocabInput] = useState('');
  const [sectionsInput, setSectionsInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !promptInstructions.trim()) {
      setError('نام قالب و دستورالعمل نگارش الزامی هستند.');
      return;
    }
    setIsSaving(true);
    try {
      const tpl: ReportTemplate = {
        id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        isDefault: false,
        name: name.trim(),
        domain: domain.trim() || 'تخصصی',
        promptInstructions: promptInstructions.trim(),
        vocabulary: vocabInput
          .split(/[،,]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 40),
        suggestedSections: sectionsInput
          .split(/[\n،,]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 15),
      };
      await onSaveTemplate(tpl);
      setName('');
      setDomain('');
      setPromptInstructions('');
      setVocabInput('');
      setSectionsInput('');
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره قالب.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">قالب‌ها و پرامپت‌های گزارش‌نویسی</h2>
          <p className="text-sm text-slate-600 mt-1">
            قالب‌های پیش‌فرض یا قالب‌های اختصاصی خود را همراه با واژگان تخصصی مدیریت کنید.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              onSignIn();
              return;
            }
            setShowForm((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'بستن فرم' : 'ساخت قالب اختصاصی'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">نام قالب</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: گزارش ممیزی مالی"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">حوزه تخصصی</label>
              <input
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="مثال: مالی و حسابرسی"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-600">
              دستورالعمل و پرامپت سیستم
            </label>
            <textarea
              rows={3}
              value={promptInstructions}
              onChange={(e) => setPromptInstructions(e.target.value)}
              placeholder="ساختار، لحن و قواعد نگارشی مورد انتظار را توضیح دهید..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">
                واژگان تخصصی (با ویرگول جدا کنید)
              </label>
              <input
                type="text"
                value={vocabInput}
                onChange={(e) => setVocabInput(e.target.value)}
                placeholder="ترازنامه، مغایرت بانکی، IFRS، نقدینگی"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">
                بخش‌های پیشنهادی (با ویرگول جدا کنید)
              </label>
              <input
                type="text"
                value={sectionsInput}
                onChange={(e) => setSectionsInput(e.target.value)}
                placeholder="خلاصه، یافته‌ها، انحرافات، توصیه‌ها"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm text-slate-700 hover:text-slate-900"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>ذخیره قالب</span>
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
          >
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-slate-900">{tpl.name}</h3>
                <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                <span className="text-xs text-slate-500">{tpl.domain}</span>
                {!tpl.isDefault && (
                  <>
                    <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                    <span className="text-xs text-teal-700 font-medium">اختصاصی</span>
                  </>
                )}
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{tpl.promptInstructions}</p>
              {tpl.vocabulary.length > 0 && (
                <p className="text-xs text-slate-500">
                  واژگان: {tpl.vocabulary.join(' · ')}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onUseTemplate(tpl.id)}
                className="px-3.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 text-slate-800 rounded-lg hover:border-teal-600 hover:text-teal-700 transition-colors whitespace-nowrap"
              >
                شروع گزارش با این قالب
              </button>
              {!tpl.isDefault && (
                <button
                  type="button"
                  onClick={() => onDeleteTemplate(tpl.id)}
                  className="p-1.5 text-slate-400 hover:text-red-700"
                  title="حذف قالب"
                  aria-label="حذف قالب"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
