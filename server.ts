import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '35mb' }));

// Shared server-side Gemini client for text reasoning & structured JSON output
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for gemini-3.5-transcribe audio transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
]);

function normalizeAudioMime(rawMime: string | undefined): string {
  if (!rawMime) return 'audio/webm';
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/mpeg') return 'audio/mp3';
  if (ALLOWED_AUDIO_MIME_TYPES.has(base)) return base;
  return 'audio/webm';
}

function getApiErrorPayload(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'کلید Gemini API معتبر نیست یا دسترسی ندارد. لطفاً تنظیمات کلید را در پنل Secrets بررسی کنید.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'سقف استفاده (Quota) از Gemini API موقتاً تکمیل شده است. کمی بعد دوباره تلاش کنید.',
    };
  }
  if (lower.includes('missing') && lower.includes('api key')) {
    return {
      status: 500,
      message: 'کلید Gemini API روی سرور تنظیم نشده است.',
    };
  }
  return {
    status: 500,
    message: `خطا در ارتباط با هوش مصنوعی: ${raw.slice(0, 260)}`,
  };
}

function ensureApiKey(): string | null {
  if (!process.env.GEMINI_API_KEY) {
    return 'کلید GEMINI_API_KEY روی سرور تنظیم نشده است. لطفاً آن را در بخش Secrets بررسی کنید.';
  }
  return null;
}

function parseJsonSafe<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const clean = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(clean) as T;
  } catch {
    return fallback;
  }
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const retryable = msg.includes('503') || msg.includes('500') || msg.includes('temporarily');
      if (!retryable || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

async function transcribeAudioBase64(audioBase64: string, mimeType: string, vocabHint?: string): Promise<string> {
  const normalizedMime = normalizeAudioMime(mimeType);
  const hint = vocabHint
    ? ` Specialized terms that may appear (preserve exact spelling): ${vocabHint}.`
    : '';

  const interaction = await withRetry(() =>
    audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: normalizedMime,
        },
        {
          type: 'text',
          text:
            'Transcribe this audio accurately in its original spoken language (primarily Persian/Farsi with any embedded English technical terms preserved faithfully). Output only the clean verbatim transcription without commentary.' +
            hint,
        },
      ],
      store: false,
    }),
  );

  return (interaction.output_text ?? '').trim();
}

interface SectionPayload {
  heading: string;
  content: string;
}

interface TemplatePayload {
  name?: string;
  domain?: string;
  promptInstructions?: string;
  vocabulary?: string[];
  suggestedSections?: string[];
}

function makeSectionIds(sections: SectionPayload[], prefix: string): Array<{ id: string; heading: string; content: string }> {
  return sections
    .filter((s) => s && (typeof s.heading === 'string' || typeof s.content === 'string'))
    .slice(0, 20)
    .map((s, idx) => ({
      id: `${prefix}_${idx + 1}`,
      heading: String(s.heading ?? `بخش ${idx + 1}`).slice(0, 180),
      content: String(s.content ?? '').slice(0, 12000),
    }));
}

async function generateStructuredDraftFromTranscript(
  transcript: string,
  template: TemplatePayload,
  extraInstructions?: string,
) {
  const vocabList = Array.isArray(template.vocabulary) ? template.vocabulary.slice(0, 40).join('، ') : '';
  const suggestedSections = Array.isArray(template.suggestedSections)
    ? template.suggestedSections.slice(0, 15).join(' | ')
    : '';

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: [
        'شما یک ویراستار و گزارش‌نویس حرفه‌ای به زبان فارسی هستید.',
        'وظیفه شما تبدیل متن پیاده‌سازی‌شده از صدا به یک گزارش رسمی، دقیق، ساختارمند و منسجم به زبان فارسی است.',
        'قوانین مهم:',
        '۱. تمام اعداد، نام‌ها، داروها، واحدها و واژگان تخصصی را دقیق حفظ کنید و هیچ داده‌ای از خودتان اختراع نکنید.',
        '۲. اگر اطلاعات مهمی در متن خام وجود ندارد، به آن اشاره نکنید یا در صورت نیاز کوتاه بنویسید «ذکر نشده / نیازمند تکمیل».',
        '۳. از نثر فارسی روان، استاندارد و رسمی با رعایت نیم‌فاصله استفاده کنید.',
        template.promptInstructions ? `دستورالعمل قالب انتخابی: ${template.promptInstructions}` : '',
        vocabList ? `واژگان تخصصی کلیدی برای رعایت و حفظ دقیق: ${vocabList}` : '',
        suggestedSections ? `ساختار پیشنهادی بخش‌ها: ${suggestedSections}` : '',
        extraInstructions ? `توضیح تکمیلی کاربر: ${extraInstructions}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      input: `متن خام گزارش:\n"""\n${transcript.slice(0, 38000)}\n"""\n\nبر اساس دستورالعمل، گزارش ساختارمند فارسی را در قالب JSON تولید کنید.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            titleFa: {
              type: 'string',
              description: 'عنوان کوتاه، دقیق و حرفه‌ای گزارش به زبان فارسی.',
            },
            summaryFa: {
              type: 'string',
              description: 'خلاصه مدیریتی گزارش در ۲ تا ۴ جمله به زبان فارسی.',
            },
            sectionsFa: {
              type: 'array',
              description: 'بخش‌های ساختارمند گزارش مطابق قالب انتخابی.',
              items: {
                type: 'object',
                properties: {
                  heading: { type: 'string', description: 'تیتر بخش به فارسی' },
                  content: { type: 'string', description: 'متن کامل و دقیق بخش به فارسی (می‌تواند شامل خطوط یا بولت‌های ساده باشد)' },
                },
                required: ['heading', 'content'],
              },
            },
            detectedTerms: {
              type: 'array',
              description: 'فهرست حداکثر ۱۵ واژه تخصصی مهم که در گزارش حفظ یا شناسایی شده‌اند.',
              items: { type: 'string' },
            },
          },
          required: ['titleFa', 'summaryFa', 'sectionsFa', 'detectedTerms'],
        },
      },
      store: false,
    }),
  );

  const parsed = parseJsonSafe<{
    titleFa?: string;
    summaryFa?: string;
    sectionsFa?: SectionPayload[];
    detectedTerms?: string[];
  }>(interaction.output_text, {});

  return {
    titleFa: String(parsed.titleFa || 'گزارش جدید').slice(0, 240),
    summaryFa: String(parsed.summaryFa || '').slice(0, 4000),
    sectionsFa: makeSectionIds(parsed.sectionsFa || [{ heading: 'شرح گزارش', content: transcript }], 'sec_fa'),
    detectedTerms: Array.isArray(parsed.detectedTerms)
      ? parsed.detectedTerms.map((t) => String(t).trim()).filter(Boolean).slice(0, 40)
      : [],
  };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
});

// Step 1A: Draft from Audio (record or upload)
app.post('/api/gemini/draft-from-audio', async (req: Request, res: Response) => {
  const keyErr = ensureApiKey();
  if (keyErr) return res.status(500).json({ error: keyErr });

  try {
    const { audioBase64, mimeType, template, extraInstructions } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      template?: TemplatePayload;
      extraInstructions?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'فایل صوتی ارسال نشده است.' });
    }
    if (audioBase64.length > 28_000_000) {
      return res.status(413).json({ error: 'حجم فایل صوتی بیش از حد مجاز (حدود ۲۰ مگابایت) است.' });
    }

    const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const vocabHint = Array.isArray(template?.vocabulary) ? template.vocabulary.slice(0, 30).join(', ') : '';

    const transcript = await transcribeAudioBase64(cleanBase64, mimeType || 'audio/webm', vocabHint);
    if (!transcript) {
      return res.status(422).json({ error: 'گفتاری در فایل صوتی تشخیص داده نشد. لطفاً صدای واضح‌تری ارسال کنید.' });
    }

    const draft = await generateStructuredDraftFromTranscript(transcript, template || {}, extraInstructions);
    return res.json({ transcript: transcript.slice(0, 40000), ...draft });
  } catch (err) {
    const { status, message } = getApiErrorPayload(err);
    return res.status(status).json({ error: message });
  }
});

// Step 1B: Draft from Text Notes
app.post('/api/gemini/draft-from-text', async (req: Request, res: Response) => {
  const keyErr = ensureApiKey();
  if (keyErr) return res.status(500).json({ error: keyErr });

  try {
    const { textNotes, template, extraInstructions } = req.body as {
      textNotes?: string;
      template?: TemplatePayload;
      extraInstructions?: string;
    };

    if (!textNotes || typeof textNotes !== 'string' || !textNotes.trim()) {
      return res.status(400).json({ error: 'متن یادداشت خالی است.' });
    }

    const transcript = textNotes.trim().slice(0, 38000);
    const draft = await generateStructuredDraftFromTranscript(transcript, template || {}, extraInstructions);
    return res.json({ transcript, ...draft });
  } catch (err) {
    const { status, message } = getApiErrorPayload(err);
    return res.status(status).json({ error: message });
  }
});

// Step 2: Manual or Voice Editing via Gemini
app.post('/api/gemini/voice-edit', async (req: Request, res: Response) => {
  const keyErr = ensureApiKey();
  if (keyErr) return res.status(500).json({ error: keyErr });

  try {
    const {
      audioBase64,
      mimeType,
      commandText,
      currentReport,
      templateName,
    } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      commandText?: string;
      currentReport?: {
        titleFa: string;
        summaryFa: string;
        sectionsFa: SectionPayload[];
      };
      templateName?: string;
    };

    if (!currentReport || !Array.isArray(currentReport.sectionsFa)) {
      return res.status(400).json({ error: 'اطلاعات گزارش فعلی ارسال نشده است.' });
    }

    let resolvedCommand = (commandText || '').trim();
    if (audioBase64 && typeof audioBase64 === 'string') {
      if (audioBase64.length > 20_000_000) {
        return res.status(413).json({ error: 'حجم فرمان صوتی بیش از حد مجاز است.' });
      }
      const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      resolvedCommand = await transcribeAudioBase64(cleanBase64, mimeType || 'audio/webm');
    }

    if (!resolvedCommand) {
      return res.status(400).json({ error: 'فرمان صوتی یا متنی برای ویرایش شناسایی نشد.' });
    }

    const reportSnapshot = JSON.stringify(
      {
        titleFa: currentReport.titleFa,
        summaryFa: currentReport.summaryFa,
        sectionsFa: currentReport.sectionsFa.map((s) => ({ heading: s.heading, content: s.content })),
      },
      null,
      2,
    );

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'شما دستیار هوشمند ویرایش گزارش فارسی هستید. فقط دقیقاً تغییری را که کاربر در فرمان ویرایشی خواسته روی گزارش اعمال کنید و سایر بخش‌ها، اعداد و واژگان تخصصی را دست‌نخورده و دقیق نگه دارید. قالب: ' +
          (templateName || 'عمومی'),
        input: `گزارش فعلی:\n${reportSnapshot}\n\nفرمان ویرایشی کاربر:\n"""\n${resolvedCommand}\n"""\n\nنسخه ویرایش‌شده گزارش را همراه با خلاصه کوتاه تغییرات در قالب JSON برگردانید.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              changeSummary: {
                type: 'string',
                description: 'خلاصه یک یا دو جمله‌ای از تغییراتی که روی گزارش اعمال شد.',
              },
              titleFa: { type: 'string' },
              summaryFa: { type: 'string' },
              sectionsFa: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    heading: { type: 'string' },
                    content: { type: 'string' },
                  },
                  required: ['heading', 'content'],
                },
              },
            },
            required: ['changeSummary', 'titleFa', 'summaryFa', 'sectionsFa'],
          },
        },
        store: false,
      }),
    );

    const parsed = parseJsonSafe<{
      changeSummary?: string;
      titleFa?: string;
      summaryFa?: string;
      sectionsFa?: SectionPayload[];
    }>(interaction.output_text, {});

    return res.json({
      commandTranscript: resolvedCommand,
      changeSummary: String(parsed.changeSummary || 'تغییرات درخواستی روی گزارش اعمال شد.').slice(0, 600),
      titleFa: String(parsed.titleFa ?? currentReport.titleFa).slice(0, 240),
      summaryFa: String(parsed.summaryFa ?? currentReport.summaryFa).slice(0, 4000),
      sectionsFa: makeSectionIds(parsed.sectionsFa || currentReport.sectionsFa, 'sec_fa'),
    });
  } catch (err) {
    const { status, message } = getApiErrorPayload(err);
    return res.status(status).json({ error: message });
  }
});

// Step 3: Smart Review & Reminders
app.post('/api/gemini/review', async (req: Request, res: Response) => {
  const keyErr = ensureApiKey();
  if (keyErr) return res.status(500).json({ error: keyErr });

  try {
    const { report, template } = req.body as {
      report?: {
        titleFa: string;
        summaryFa: string;
        sectionsFa: SectionPayload[];
        transcript?: string;
      };
      template?: TemplatePayload;
    };

    if (!report || !Array.isArray(report.sectionsFa) || report.sectionsFa.length === 0) {
      return res.status(400).json({ error: 'برای بررسی هوشمند، گزارش باید حداقل یک بخش داشته باشد.' });
    }

    const reportText = JSON.stringify(
      {
        titleFa: report.titleFa,
        summaryFa: report.summaryFa,
        sectionsFa: report.sectionsFa.map((s) => ({ heading: s.heading, content: s.content })),
      },
      null,
      2,
    );

    const transcriptCompare = report.transcript
      ? `\n\nمتن خام اولیه صدا (برای تشخیص موارد جاافتاده):\n"""\n${report.transcript.slice(0, 15000)}\n"""`
      : '';

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'شما بازبین ارشد گزارش‌های تخصصی به زبان فارسی هستید. گزارش را با دقت از نظر موارد احتمالی جاافتاده (missing)، یادآوری‌های مهم فنی/اجرایی/حقوقی (reminder) و پیشنهادهای تکمیلی نگارشی و محتوایی (suggestion) بررسی کنید. هیچ نمره عددی مصنوعی ندهید. هر مورد باید مشخص، کاربردی و مستقیماً مرتبط با محتوای همین گزارش باشد.',
        input: `قالب گزارش: ${template?.name || 'عمومی'} (${template?.domain || ''})\nدستورالعمل قالب: ${template?.promptInstructions || ''}\n\nگزارش ویرایش‌شده:\n${reportText}${transcriptCompare}\n\nبازبینی را در قالب JSON برگردانید.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reviewSummary: {
                type: 'string',
                description: 'جمع‌بندی کوتاه و حرفه‌ای از وضعیت فعلی گزارش و نکات کلیدی پیش از نهایی‌سازی.',
              },
              items: {
                type: 'array',
                description: 'بین ۳ تا ۱۰ مورد مشخص و کاربردی.',
                items: {
                  type: 'object',
                  properties: {
                    category: {
                      type: 'string',
                      enum: ['missing', 'reminder', 'suggestion'],
                    },
                    priority: {
                      type: 'string',
                      enum: ['high', 'medium', 'low'],
                    },
                    title: { type: 'string', description: 'عنوان کوتاه نکته' },
                    detail: { type: 'string', description: 'توضیح دلیل اهمیت و جزئیات' },
                    suggestedAddition: {
                      type: 'string',
                      description: 'متن یا فرمان پیشنهادی آماده برای افزودن به گزارش',
                    },
                  },
                  required: ['category', 'priority', 'title', 'detail', 'suggestedAddition'],
                },
              },
            },
            required: ['reviewSummary', 'items'],
          },
        },
        store: false,
      }),
    );

    const parsed = parseJsonSafe<{
      reviewSummary?: string;
      items?: Array<{
        category?: string;
        priority?: string;
        title?: string;
        detail?: string;
        suggestedAddition?: string;
      }>;
    }>(interaction.output_text, {});

    const items = (parsed.items || []).slice(0, 30).map((item, idx) => ({
      id: `rev_${Date.now()}_${idx + 1}`,
      category:
        item.category === 'missing' || item.category === 'reminder' || item.category === 'suggestion'
          ? item.category
          : 'suggestion',
      priority:
        item.priority === 'high' || item.priority === 'medium' || item.priority === 'low'
          ? item.priority
          : 'medium',
      title: String(item.title || 'نکته بازبینی').slice(0, 200),
      detail: String(item.detail || '').slice(0, 1000),
      suggestedAddition: String(item.suggestedAddition || '').slice(0, 1000),
      resolved: false,
    }));

    return res.json({
      reviewSummary: String(parsed.reviewSummary || 'بررسی هوشمند گزارش انجام شد.').slice(0, 2000),
      reviewItems: items,
    });
  } catch (err) {
    const { status, message } = getApiErrorPayload(err);
    return res.status(status).json({ error: message });
  }
});

// Step 4: Bilingual Final Output (Persian -> Formal English)
app.post('/api/gemini/bilingual', async (req: Request, res: Response) => {
  const keyErr = ensureApiKey();
  if (keyErr) return res.status(500).json({ error: keyErr });

  try {
    const { report, templateName } = req.body as {
      report?: {
        titleFa: string;
        summaryFa: string;
        sectionsFa: SectionPayload[];
      };
      templateName?: string;
    };

    if (!report || !report.titleFa) {
      return res.status(400).json({ error: 'اطلاعات گزارش برای ترجمه دوزبانه ناقص است.' });
    }

    const inputPayload = JSON.stringify(
      {
        titleFa: report.titleFa,
        summaryFa: report.summaryFa,
        sectionsFa: (report.sectionsFa || []).map((s) => ({ heading: s.heading, content: s.content })),
      },
      null,
      2,
    );

    const interaction = await withRetry(() =>
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a senior bilingual Persian-to-English technical and executive translator. Translate the approved Persian report into crisp, formal, publication-grade English. Preserve every number, unit, proper noun, medication/device name, and section order exactly. Return only valid JSON matching the schema.',
        input: `Report Template: ${templateName || 'General Report'}\n\nApproved Persian Report:\n${inputPayload}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              titleEn: { type: 'string', description: 'Formal English title matching the Persian title.' },
              summaryEn: { type: 'string', description: 'Formal English executive summary.' },
              sectionsEn: {
                type: 'array',
                description: 'Ordered sections matching the exact order of sectionsFa.',
                items: {
                  type: 'object',
                  properties: {
                    heading: { type: 'string' },
                    content: { type: 'string' },
                  },
                  required: ['heading', 'content'],
                },
              },
            },
            required: ['titleEn', 'summaryEn', 'sectionsEn'],
          },
        },
        store: false,
      }),
    );

    const parsed = parseJsonSafe<{
      titleEn?: string;
      summaryEn?: string;
      sectionsEn?: SectionPayload[];
    }>(interaction.output_text, {});

    return res.json({
      titleEn: String(parsed.titleEn || report.titleFa).slice(0, 240),
      summaryEn: String(parsed.summaryEn || '').slice(0, 4000),
      sectionsEn: makeSectionIds(parsed.sectionsEn || [], 'sec_en'),
    });
  } catch (err) {
    const { status, message } = getApiErrorPayload(err);
    return res.status(status).json({ error: message });
  }
});

// Mount Vite in dev or serve static build in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
