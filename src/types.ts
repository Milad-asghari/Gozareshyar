export type ReportStatus = 'draft' | 'reviewed' | 'finalized';

export type WorkflowStep = 1 | 2 | 3 | 4;

export type AppView = 'workspace' | 'history' | 'templates';

export type BilingualViewMode = 'fa' | 'en' | 'both';

export type ReviewCategory = 'missing' | 'reminder' | 'suggestion';

export type ReviewPriority = 'high' | 'medium' | 'low';

export interface ReportSection {
  id: string;
  heading: string;
  content: string;
}

export interface ReviewItem {
  id: string;
  category: ReviewCategory;
  priority: ReviewPriority;
  title: string;
  detail: string;
  suggestedAddition: string;
  resolved: boolean;
}

export interface ReportRecord {
  id: string;
  ownerId: string;
  referenceCode: string;
  titleFa: string;
  summaryFa: string;
  templateId: string;
  templateName: string;
  status: ReportStatus;
  transcript: string;
  sectionsFa: ReportSection[];
  detectedTerms: string[];
  reviewSummary: string;
  reviewItems: ReviewItem[];
  titleEn: string;
  summaryEn: string;
  sectionsEn: ReportSection[];
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface ReportTemplate {
  id: string;
  ownerId?: string;
  isDefault?: boolean;
  name: string;
  domain: string;
  description?: string;
  promptInstructions: string;
  vocabulary: string[];
  suggestedSections: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

// Validation limits synchronized verbatim with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  REF_CODE_MAX: 32,
  TITLE_MAX: 240,
  SUMMARY_MAX: 4000,
  TEMPLATE_ID_MAX: 80,
  TEMPLATE_NAME_MAX: 120,
  DOMAIN_MAX: 80,
  PROMPT_MAX: 3000,
  TRANSCRIPT_MAX: 40000,
  REVIEW_SUMMARY_MAX: 2000,
  SECTIONS_MAX: 20,
  TERMS_MAX: 40,
  REVIEW_ITEMS_MAX: 30,
  SUGGESTED_SECTIONS_MAX: 15,
} as const;

export function sanitizeId(input: string, fallback = 'item'): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, BLUEPRINT_LIMITS.ID_MAX);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function clampText(input: string, maxLen: number): string {
  return (input ?? '').toString().slice(0, maxLen);
}

export function generateReferenceCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `RPT-${yy}${mm}${dd}-${rand}`;
}

export function createEmptyReport(template: ReportTemplate, ownerId = ''): ReportRecord {
  const id = `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    ownerId,
    referenceCode: generateReferenceCode(),
    titleFa: '',
    summaryFa: '',
    templateId: sanitizeId(template.id, 'general'),
    templateName: clampText(template.name, BLUEPRINT_LIMITS.TEMPLATE_NAME_MAX),
    status: 'draft',
    transcript: '',
    sectionsFa: [],
    detectedTerms: [],
    reviewSummary: '',
    reviewItems: [],
    titleEn: '',
    summaryEn: '',
    sectionsEn: [],
  };
}
