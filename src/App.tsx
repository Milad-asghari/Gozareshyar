import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Check,
  FilePlus2,
  FolderClock,
  LayoutTemplate,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Mic,
  PenLine,
  Printer,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AppView,
  createEmptyReport,
  ReportRecord,
  ReportTemplate,
  ReviewItem,
  WorkflowStep,
} from './types';
import { DEFAULT_TEMPLATES } from './data/defaultTemplates';
import {
  auth,
  deleteUserReport,
  deleteUserTemplate,
  listUserReports,
  listUserTemplates,
  saveUserReport,
  saveUserTemplate,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  draftFromAudioApi,
  draftFromTextApi,
  generateBilingualApi,
  reviewReportApi,
  voiceEditApi,
} from './lib/api';
import { blobToBase64 } from './lib/audio';
import { parseFriendlyError } from './lib/format';
import { StepAudioDraft } from './components/StepAudioDraft';
import { StepEditor } from './components/StepEditor';
import { StepReview } from './components/StepReview';
import { StepBilingualExport } from './components/StepBilingualExport';
import { HistoryPanel } from './components/HistoryPanel';
import { TemplatesPanel } from './components/TemplatesPanel';

const STEPS: Array<{ id: WorkflowStep; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 1, label: 'صدا و پیش‌نویس', icon: Mic },
  { id: 2, label: 'ویرایش دستی و صوتی', icon: PenLine },
  { id: 3, label: 'بررسی هوشمند', icon: ShieldCheck },
  { id: 4, label: 'خروجی دوزبانه', icon: Printer },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [activeView, setActiveView] = useState<AppView>('workspace');
  const [currentStep, setCurrentStep] = useState<WorkflowStep>(1);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [savedReports, setSavedReports] = useState<ReportRecord[]>([]);
  const [customTemplates, setCustomTemplates] = useState<ReportTemplate[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(DEFAULT_TEMPLATES[0].id);
  const [report, setReport] = useState<ReportRecord>(() =>
    createEmptyReport(DEFAULT_TEMPLATES[0]),
  );
  const [isPersisted, setIsPersisted] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<ReportRecord | null>(null);
  const [lastEditSummary, setLastEditSummary] = useState<{ command: string; summary: string } | null>(null);

  // Loading states
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEditingAi, setIsEditingAi] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [isApplyingItem, setIsApplyingItem] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');

  const allTemplates = useMemo(
    () => [...DEFAULT_TEMPLATES, ...customTemplates],
    [customTemplates],
  );

  const activeTemplate = useMemo(
    () => allTemplates.find((t) => t.id === selectedTemplateId) || DEFAULT_TEMPLATES[0],
    [allTemplates, selectedTemplateId],
  );

  const showNotice = useCallback((msg: string) => {
    setNoticeMessage(msg);
    setTimeout(() => {
      setNoticeMessage((prev) => (prev === msg ? '' : prev));
    }, 3200);
  }, []);

  const loadCloudData = useCallback(async (uid: string) => {
    setIsLoadingHistory(true);
    try {
      const [reps, tpls] = await Promise.all([
        listUserReports(uid),
        listUserTemplates(uid),
      ]);
      setSavedReports(reps);
      setCustomTemplates(tpls);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        void loadCloudData(currentUser.uid);
      } else {
        setSavedReports([]);
        setCustomTemplates([]);
      }
    });
    return unsubscribe;
  }, [loadCloudData]);

  const handleSignIn = async () => {
    setErrorMessage('');
    try {
      const signedIn = await signInWithGoogle();
      showNotice(`خوش آمدید، ${signedIn.displayName || 'کاربر گرامی'}`);
    } catch (err) {
      const msg = parseFriendlyError(err);
      if (!msg.toLowerCase().includes('closed-by-user')) {
        setErrorMessage(msg);
      }
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setIsPersisted(false);
    showNotice('از حساب کاربری خارج شدید.');
  };

  const startNewReport = (templateId?: string) => {
    const tpl =
      allTemplates.find((t) => t.id === (templateId || selectedTemplateId)) ||
      DEFAULT_TEMPLATES[0];
    setSelectedTemplateId(tpl.id);
    setReport(createEmptyReport(tpl, user?.uid || ''));
    setIsPersisted(false);
    setIsDirty(false);
    setUndoSnapshot(null);
    setLastEditSummary(null);
    setCurrentStep(1);
    setActiveView('workspace');
    setMobileMenuOpen(false);
    setErrorMessage('');
  };

  const updateReportLocal = useCallback((updater: (prev: ReportRecord) => ReportRecord) => {
    setReport((prev) => updater(prev));
    setIsDirty(true);
  }, []);

  const persistReport = useCallback(
    async (
      targetReport: ReportRecord,
      existingFlag: boolean,
      overrideStatus?: ReportRecord['status'],
    ): Promise<ReportRecord | null> => {
      if (!user) return null;
      const saved = await saveUserReport(user.uid, targetReport, existingFlag, overrideStatus);
      setReport(saved);
      setIsPersisted(true);
      setIsDirty(false);
      setSavedReports((prev) => {
        const idx = prev.findIndex((r) => r.id === saved.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = saved;
          return next.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        }
        return [saved, ...prev];
      });
      return saved;
    },
    [user],
  );

  const handleManualSave = async () => {
    setErrorMessage('');
    if (!user) {
      await handleSignIn();
      return;
    }
    if (!report.titleFa.trim() && report.sectionsFa.length === 0) {
      setErrorMessage('ابتدا یک پیش‌نویس گزارش ایجاد کنید تا قابل ذخیره باشد.');
      return;
    }
    setIsSaving(true);
    try {
      await persistReport(report, isPersisted);
      showNotice('گزارش با موفقیت در آرشیو ذخیره شد.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsSaving(false);
    }
  };

  // Step 1: Generate Draft from Audio
  const handleGenerateFromAudio = async (blob: Blob, extraInstructions: string) => {
    setErrorMessage('');
    setIsGenerating(true);
    try {
      const audioBase64 = await blobToBase64(blob);
      const draft = await draftFromAudioApi({
        audioBase64,
        mimeType: blob.type || 'audio/webm',
        template: activeTemplate,
        extraInstructions,
      });
      const updated: ReportRecord = {
        ...report,
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        transcript: draft.transcript,
        titleFa: draft.titleFa,
        summaryFa: draft.summaryFa,
        sectionsFa: draft.sectionsFa,
        detectedTerms: draft.detectedTerms,
        status: 'draft',
      };
      setReport(updated);
      setIsDirty(true);
      setUndoSnapshot(null);
      setLastEditSummary(null);
      setCurrentStep(2);
      if (user) {
        await persistReport(updated, isPersisted);
        showNotice('پیش‌نویس گزارش تولید و در آرشیو ذخیره شد.');
      } else {
        showNotice('پیش‌نویس گزارش آماده ویرایش است.');
      }
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsGenerating(false);
    }
  };

  // Step 1: Generate Draft from Text
  const handleGenerateFromText = async (textNotes: string, extraInstructions: string) => {
    setErrorMessage('');
    setIsGenerating(true);
    try {
      const draft = await draftFromTextApi({
        textNotes,
        template: activeTemplate,
        extraInstructions,
      });
      const updated: ReportRecord = {
        ...report,
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        transcript: draft.transcript,
        titleFa: draft.titleFa,
        summaryFa: draft.summaryFa,
        sectionsFa: draft.sectionsFa,
        detectedTerms: draft.detectedTerms,
        status: 'draft',
      };
      setReport(updated);
      setIsDirty(true);
      setUndoSnapshot(null);
      setLastEditSummary(null);
      setCurrentStep(2);
      if (user) {
        await persistReport(updated, isPersisted);
        showNotice('پیش‌نویس گزارش تولید و در آرشیو ذخیره شد.');
      } else {
        showNotice('پیش‌نویس گزارش آماده ویرایش است.');
      }
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsGenerating(false);
    }
  };

  // Step 2: Voice Edit (audio command)
  const handleVoiceEditAudio = async (blob: Blob) => {
    setErrorMessage('');
    setIsEditingAi(true);
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await voiceEditApi({
        audioBase64,
        mimeType: blob.type || 'audio/webm',
        currentReport: {
          titleFa: report.titleFa,
          summaryFa: report.summaryFa,
          sectionsFa: report.sectionsFa,
        },
        templateName: report.templateName,
      });
      setUndoSnapshot(report);
      const updated: ReportRecord = {
        ...report,
        titleFa: res.titleFa,
        summaryFa: res.summaryFa,
        sectionsFa: res.sectionsFa,
      };
      setReport(updated);
      setIsDirty(true);
      setLastEditSummary({ command: res.commandTranscript, summary: res.changeSummary });
      showNotice('تغییرات صوتی روی گزارش اعمال شد.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsEditingAi(false);
    }
  };

  // Step 2: Voice Edit (typed command)
  const handleVoiceEditText = async (command: string) => {
    setErrorMessage('');
    setIsEditingAi(true);
    try {
      const res = await voiceEditApi({
        commandText: command,
        currentReport: {
          titleFa: report.titleFa,
          summaryFa: report.summaryFa,
          sectionsFa: report.sectionsFa,
        },
        templateName: report.templateName,
      });
      setUndoSnapshot(report);
      const updated: ReportRecord = {
        ...report,
        titleFa: res.titleFa,
        summaryFa: res.summaryFa,
        sectionsFa: res.sectionsFa,
      };
      setReport(updated);
      setIsDirty(true);
      setLastEditSummary({ command: res.commandTranscript, summary: res.changeSummary });
      showNotice('فرمان ویرایشی اعمال شد.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsEditingAi(false);
    }
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;
    setReport(undoSnapshot);
    setUndoSnapshot(null);
    setLastEditSummary(null);
    setIsDirty(true);
    showNotice('آخرین تغییر بازگردانی شد.');
  };

  // Step 3: Smart Review
  const handleRunReview = async () => {
    setErrorMessage('');
    setIsReviewing(true);
    try {
      const res = await reviewReportApi({
        report: {
          titleFa: report.titleFa,
          summaryFa: report.summaryFa,
          sectionsFa: report.sectionsFa,
          transcript: report.transcript,
        },
        template: activeTemplate,
      });
      const updated: ReportRecord = {
        ...report,
        reviewSummary: res.reviewSummary,
        reviewItems: res.reviewItems,
        status: report.status === 'finalized' ? 'finalized' : 'reviewed',
      };
      setReport(updated);
      setIsDirty(true);
      if (user) {
        await persistReport(updated, isPersisted, updated.status);
      }
      showNotice('بررسی هوشمند گزارش تکمیل شد.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsReviewing(false);
    }
  };

  const handleToggleReviewItem = (itemId: string) => {
    updateReportLocal((prev) => ({
      ...prev,
      reviewItems: prev.reviewItems.map((i) =>
        i.id === itemId ? { ...i, resolved: !i.resolved } : i,
      ),
    }));
  };

  const handleApplySuggestion = async (item: ReviewItem) => {
    setErrorMessage('');
    setIsApplyingItem(item.id);
    try {
      const res = await voiceEditApi({
        commandText: `این پیشنهاد بازبینی را به‌صورت دقیق و هماهنگ با لحن گزارش اضافه یا اصلاح کن: «${item.title}» — ${item.suggestedAddition}`,
        currentReport: {
          titleFa: report.titleFa,
          summaryFa: report.summaryFa,
          sectionsFa: report.sectionsFa,
        },
        templateName: report.templateName,
      });
      setUndoSnapshot(report);
      setReport((prev) => ({
        ...prev,
        titleFa: res.titleFa,
        summaryFa: res.summaryFa,
        sectionsFa: res.sectionsFa,
        reviewItems: prev.reviewItems.map((i) =>
          i.id === item.id ? { ...i, resolved: true } : i,
        ),
      }));
      setIsDirty(true);
      showNotice(`پیشنهاد «${item.title}» در گزارش اعمال شد.`);
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsApplyingItem(null);
    }
  };

  // Step 4: Generate English Bilingual Output
  const handleGenerateBilingual = async () => {
    setErrorMessage('');
    setIsTranslating(true);
    try {
      const res = await generateBilingualApi({
        report: {
          titleFa: report.titleFa,
          summaryFa: report.summaryFa,
          sectionsFa: report.sectionsFa,
        },
        templateName: report.templateName,
      });
      const updated: ReportRecord = {
        ...report,
        titleEn: res.titleEn,
        summaryEn: res.summaryEn,
        sectionsEn: res.sectionsEn,
      };
      setReport(updated);
      setIsDirty(true);
      if (user) {
        await persistReport(updated, isPersisted);
      }
      showNotice('نسخه انگلیسی گزارش با موفقیت تولید شد.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsTranslating(false);
    }
  };

  const handleFinalize = async () => {
    setErrorMessage('');
    if (!user) {
      await handleSignIn();
      return;
    }
    setIsFinalizing(true);
    try {
      await persistReport(report, isPersisted, 'finalized');
      showNotice('گزارش نهایی شد و در تاریخچه قفل گردید.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    } finally {
      setIsFinalizing(false);
    }
  };

  const handleOpenSavedReport = (item: ReportRecord, jumpToExport = false) => {
    setReport(item);
    setSelectedTemplateId(item.templateId || DEFAULT_TEMPLATES[0].id);
    setIsPersisted(true);
    setIsDirty(false);
    setUndoSnapshot(null);
    setLastEditSummary(null);
    setCurrentStep(jumpToExport ? 4 : item.status === 'finalized' ? 4 : 2);
    setActiveView('workspace');
    setMobileMenuOpen(false);
  };

  const handleDeleteSavedReport = async (reportId: string) => {
    if (!user) return;
    setErrorMessage('');
    try {
      await deleteUserReport(user.uid, reportId);
      setSavedReports((prev) => prev.filter((r) => r.id !== reportId));
      if (report.id === reportId) {
        startNewReport();
      }
      showNotice('گزارش از تاریخچه حذف شد.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    }
  };

  const handleSaveTemplate = async (tpl: ReportTemplate) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    const saved = await saveUserTemplate(user.uid, tpl);
    setCustomTemplates((prev) => [saved, ...prev.filter((t) => t.id !== saved.id)]);
    showNotice('قالب اختصاصی ذخیره شد.');
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!user) return;
    try {
      await deleteUserTemplate(user.uid, templateId);
      setCustomTemplates((prev) => prev.filter((t) => t.id !== templateId));
      if (selectedTemplateId === templateId) {
        setSelectedTemplateId(DEFAULT_TEMPLATES[0].id);
      }
      showNotice('قالب حذف شد.');
    } catch (err) {
      setErrorMessage(parseFriendlyError(err));
    }
  };

  const hasDraft = report.sectionsFa.length > 0 || Boolean(report.titleFa.trim());
  const isFinalized = report.status === 'finalized';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-l border-slate-200">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-100 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveView('workspace');
            setMobileMenuOpen(false);
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          گزارش‌یار
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
          aria-label="بستن منو"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 shrink-0">
        <button
          type="button"
          onClick={() => startNewReport()}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>گزارش جدید</span>
        </button>
      </div>

      <nav className="px-3 space-y-1 shrink-0" aria-label="منوی اصلی">
        {(
          [
            { id: 'workspace', label: 'میز کار گزارش', icon: PenLine },
            {
              id: 'history',
              label: `تاریخچه و آرشیو${savedReports.length > 0 ? ` (${savedReports.length})` : ''}`,
              icon: FolderClock,
            },
            { id: 'templates', label: 'قالب‌ها', icon: LayoutTemplate },
          ] as const
        ).map((nav) => {
          const Icon = nav.icon;
          const active = activeView === nav.id;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => {
                setActiveView(nav.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-100 text-slate-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{nav.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Recent reports quick list */}
      <div className="mt-6 px-4 flex-1 overflow-y-auto">
        {savedReports.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-400 px-1">گزارش‌های اخیر</div>
            <div className="space-y-0.5">
              {savedReports.slice(0, 6).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenSavedReport(item)}
                  className={`w-full text-right px-2.5 py-2 rounded-lg text-xs transition-colors ${
                    report.id === item.id && activeView === 'workspace'
                      ? 'bg-teal-50 text-teal-900 font-medium'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="truncate">{item.titleFa || 'گزارش بدون عنوان'}</div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    {item.referenceCode}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Account Footer */}
      <div className="p-4 border-t border-slate-100 shrink-0">
        {!authReady ? (
          <div className="h-9 bg-slate-100 rounded-lg animate-pulse" />
        ) : user ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'کاربر'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center text-xs font-semibold shrink-0">
                  {(user.displayName || 'ک').slice(0, 1)}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {user.displayName || 'کاربر'}
                </div>
                <div className="text-[11px] text-slate-500 truncate font-en" dir="ltr">
                  {user.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 text-slate-400 hover:text-slate-800 shrink-0"
              title="خروج از حساب"
              aria-label="خروج از حساب"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSignIn}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>ورود با Google برای ذخیره</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-[#F6F7F9] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 shrink-0"
              aria-label="باز کردن منو"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap shrink-0">
                {activeView === 'workspace'
                  ? 'میز کار گزارش'
                  : activeView === 'history'
                    ? 'تاریخچه و آرشیو'
                    : 'قالب‌ها'}
              </span>
              {activeView === 'workspace' && (
                <>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <span className="font-medium text-slate-900 truncate max-w-[200px] sm:max-w-md">
                    {report.titleFa || 'پیش‌نویس جدید'}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeView === 'workspace' && hasDraft && (
              <>
                {isPersisted && !isDirty && !isSaving && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-500 whitespace-nowrap">
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>ذخیره شده</span>
                  </span>
                )}
                {!isFinalized && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleManualSave}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{user ? 'ذخیره در آرشیو' : 'ورود و ذخیره'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Feedback Banners */}
          {errorMessage && (
            <div className="no-print flex items-start justify-between gap-3 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm">
              <span className="leading-relaxed">{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage('')}
                className="text-red-600 hover:text-red-900 shrink-0"
                aria-label="بستن پیام خطا"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {noticeMessage && (
            <div className="no-print flex items-center justify-between gap-3 bg-teal-50 border border-teal-200 text-teal-900 rounded-xl px-4 py-2.5 text-sm">
              <span>{noticeMessage}</span>
              <button
                type="button"
                onClick={() => setNoticeMessage('')}
                className="text-teal-700 hover:text-teal-950 shrink-0"
                aria-label="بستن پیام"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeView === 'workspace' && (
            <>
              {/* 4-Step Segmented Stepper */}
              <div className="no-print bg-white border border-slate-200 rounded-xl p-1.5 overflow-x-auto">
                <div className="flex items-center gap-1 min-w-max">
                  {STEPS.map((step) => {
                    const Icon = step.icon;
                    const active = currentStep === step.id;
                    const lockedByNoDraft = step.id > 1 && !hasDraft;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        disabled={lockedByNoDraft}
                        onClick={() => setCurrentStep(step.id)}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{step.id}. {step.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {isFinalized && currentStep < 4 && (
                <div className="no-print text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
                  <span>این گزارش نهایی و قفل شده است. نسخه قابل چاپ از مرحله ۴ در دسترس است.</span>
                  <button
                    type="button"
                    onClick={() => setCurrentStep(4)}
                    className="font-medium underline whitespace-nowrap"
                  >
                    مشاهده خروجی
                  </button>
                </div>
              )}

              {currentStep === 1 && (
                <StepAudioDraft
                  templates={allTemplates}
                  selectedTemplateId={selectedTemplateId}
                  onSelectTemplate={setSelectedTemplateId}
                  onGenerateFromAudio={handleGenerateFromAudio}
                  onGenerateFromText={handleGenerateFromText}
                  isGenerating={isGenerating}
                  disabled={isFinalized}
                  hasExistingDraft={hasDraft}
                  onGoToEditor={() => setCurrentStep(2)}
                />
              )}

              {currentStep === 2 && (
                <StepEditor
                  report={report}
                  onChangeReport={updateReportLocal}
                  onVoiceEditAudio={handleVoiceEditAudio}
                  onVoiceEditText={handleVoiceEditText}
                  isEditingAi={isEditingAi}
                  lastEditSummary={lastEditSummary}
                  canUndo={Boolean(undoSnapshot)}
                  onUndo={handleUndo}
                  readOnly={isFinalized}
                  onProceedToReview={() => setCurrentStep(3)}
                />
              )}

              {currentStep === 3 && (
                <StepReview
                  report={report}
                  isReviewing={isReviewing}
                  isApplyingItem={isApplyingItem}
                  onRunReview={handleRunReview}
                  onToggleResolved={handleToggleReviewItem}
                  onApplySuggestion={handleApplySuggestion}
                  readOnly={isFinalized}
                  onProceedToExport={() => setCurrentStep(4)}
                />
              )}

              {currentStep === 4 && (
                <StepBilingualExport
                  report={report}
                  isTranslating={isTranslating}
                  isFinalizing={isFinalizing}
                  onGenerateBilingual={handleGenerateBilingual}
                  onChangeReport={updateReportLocal}
                  onFinalize={handleFinalize}
                  canFinalize={Boolean(user)}
                />
              )}
            </>
          )}

          {activeView === 'history' && (
            <HistoryPanel
              isAuthenticated={Boolean(user)}
              reports={savedReports}
              isLoading={isLoadingHistory}
              onSignIn={handleSignIn}
              onNewReport={() => startNewReport()}
              onOpenReport={handleOpenSavedReport}
              onDeleteReport={handleDeleteSavedReport}
            />
          )}

          {activeView === 'templates' && (
            <TemplatesPanel
              templates={allTemplates}
              isAuthenticated={Boolean(user)}
              onSignIn={handleSignIn}
              onSaveTemplate={handleSaveTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onUseTemplate={(tplId) => startNewReport(tplId)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
