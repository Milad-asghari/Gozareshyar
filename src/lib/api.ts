import { ReportSection, ReportTemplate, ReviewItem } from '../types';

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `خطا در پاسخ سرور (${res.status})`);
  }
  return data;
}

export interface DraftResponse {
  transcript: string;
  titleFa: string;
  summaryFa: string;
  sectionsFa: ReportSection[];
  detectedTerms: string[];
}

export async function draftFromAudioApi(params: {
  audioBase64: string;
  mimeType: string;
  template: ReportTemplate;
  extraInstructions?: string;
}): Promise<DraftResponse> {
  return postJson<DraftResponse>('/api/gemini/draft-from-audio', params);
}

export async function draftFromTextApi(params: {
  textNotes: string;
  template: ReportTemplate;
  extraInstructions?: string;
}): Promise<DraftResponse> {
  return postJson<DraftResponse>('/api/gemini/draft-from-text', params);
}

export interface VoiceEditResponse {
  commandTranscript: string;
  changeSummary: string;
  titleFa: string;
  summaryFa: string;
  sectionsFa: ReportSection[];
}

export async function voiceEditApi(params: {
  audioBase64?: string;
  mimeType?: string;
  commandText?: string;
  currentReport: {
    titleFa: string;
    summaryFa: string;
    sectionsFa: ReportSection[];
  };
  templateName: string;
}): Promise<VoiceEditResponse> {
  return postJson<VoiceEditResponse>('/api/gemini/voice-edit', params);
}

export interface ReviewResponse {
  reviewSummary: string;
  reviewItems: ReviewItem[];
}

export async function reviewReportApi(params: {
  report: {
    titleFa: string;
    summaryFa: string;
    sectionsFa: ReportSection[];
    transcript?: string;
  };
  template: ReportTemplate;
}): Promise<ReviewResponse> {
  return postJson<ReviewResponse>('/api/gemini/review', params);
}

export interface BilingualResponse {
  titleEn: string;
  summaryEn: string;
  sectionsEn: ReportSection[];
}

export async function generateBilingualApi(params: {
  report: {
    titleFa: string;
    summaryFa: string;
    sectionsFa: ReportSection[];
  };
  templateName: string;
}): Promise<BilingualResponse> {
  return postJson<BilingualResponse>('/api/gemini/bilingual', params);
}
