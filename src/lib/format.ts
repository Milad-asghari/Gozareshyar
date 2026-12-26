import { BilingualViewMode, ReportRecord, ReportStatus } from '../types';

export function formatPersianDate(ms?: number): string {
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

export function formatEnglishDate(ms?: number): string {
  if (!ms) return new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  try {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString('en-US');
  }
}

export function getStatusLabelFa(status: ReportStatus): string {
  switch (status) {
    case 'finalized':
      return 'نهایی و تاییدشده';
    case 'reviewed':
      return 'بازبینی‌شده';
    default:
      return 'پیش‌نویس';
  }
}

export function getStatusColorClass(status: ReportStatus): string {
  switch (status) {
    case 'finalized':
      return 'text-emerald-700';
    case 'reviewed':
      return 'text-teal-700';
    default:
      return 'text-amber-700';
  }
}

export function buildMarkdownExport(report: ReportRecord, mode: BilingualViewMode): string {
  const parts: string[] = [];

  if (mode === 'fa' || mode === 'both') {
    parts.push(`# ${report.titleFa || 'گزارش بدون عنوان'}`);
    parts.push(`کد مرجع: ${report.referenceCode} | قالب: ${report.templateName}`);
    if (report.summaryFa) {
      parts.push(`\n## خلاصه اجرایی\n${report.summaryFa}`);
    }
    for (const sec of report.sectionsFa) {
      parts.push(`\n## ${sec.heading}\n${sec.content}`);
    }
  }

  if (mode === 'both') {
    parts.push('\n---\n');
  }

  if (mode === 'en' || mode === 'both') {
    parts.push(`# ${report.titleEn || report.titleFa || 'Untitled Report'}`);
    parts.push(`Reference: ${report.referenceCode}`);
    if (report.summaryEn) {
      parts.push(`\n## Executive Summary\n${report.summaryEn}`);
    }
    for (const sec of report.sectionsEn) {
      parts.push(`\n## ${sec.heading}\n${sec.content}`);
    }
  }

  return parts.join('\n').trim() + '\n';
}

export function parseFriendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
      return 'دسترسی به پایگاه‌داده رد شد. لطفاً وارد حساب کاربری تاییدشده شوید و دوباره تلاش کنید.';
    }
    if (parsed.error && parsed.error.toLowerCase().includes('quota')) {
      return 'سقف روزانه پایگاه‌داده تکمیل شده است. سهمیه فردا بازنشانی می‌شود.';
    }
    if (parsed.error) return parsed.error;
  } catch {
    // Plain text error
  }
  return raw;
}
