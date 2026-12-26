import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BLUEPRINT_LIMITS,
  clampText,
  ReportRecord,
  ReportStatus,
  ReportTemplate,
  sanitizeId,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
    return (val as { seconds: number }).seconds * 1000;
  }
  return Date.now();
}

function sanitizeReportPayload(report: ReportRecord, uid: string) {
  const sectionsFa = (report.sectionsFa || []).slice(0, BLUEPRINT_LIMITS.SECTIONS_MAX).map((s, i) => ({
    id: sanitizeId(s.id || `sec_fa_${i + 1}`, `sec_fa_${i + 1}`),
    heading: clampText(s.heading || `بخش ${i + 1}`, 180),
    content: clampText(s.content || '', 12000),
  }));

  const sectionsEn = (report.sectionsEn || []).slice(0, BLUEPRINT_LIMITS.SECTIONS_MAX).map((s, i) => ({
    id: sanitizeId(s.id || `sec_en_${i + 1}`, `sec_en_${i + 1}`),
    heading: clampText(s.heading || `Section ${i + 1}`, 180),
    content: clampText(s.content || '', 12000),
  }));

  const detectedTerms = (report.detectedTerms || [])
    .map((t) => clampText(String(t).trim(), 80))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.TERMS_MAX);

  const reviewItems = (report.reviewItems || []).slice(0, BLUEPRINT_LIMITS.REVIEW_ITEMS_MAX).map((item, i) => ({
    id: sanitizeId(item.id || `rev_${i + 1}`, `rev_${i + 1}`),
    category:
      item.category === 'missing' || item.category === 'reminder' || item.category === 'suggestion'
        ? item.category
        : 'suggestion',
    priority:
      item.priority === 'high' || item.priority === 'medium' || item.priority === 'low'
        ? item.priority
        : 'medium',
    title: clampText(item.title || 'نکته', 200),
    detail: clampText(item.detail || '', 1000),
    suggestedAddition: clampText(item.suggestedAddition || '', 1000),
    resolved: Boolean(item.resolved),
  }));

  const status: ReportStatus =
    report.status === 'finalized' || report.status === 'reviewed' || report.status === 'draft'
      ? report.status
      : 'draft';

  return {
    ownerId: uid,
    referenceCode: sanitizeId(report.referenceCode || 'RPT-0000', 'RPT-0000').slice(0, BLUEPRINT_LIMITS.REF_CODE_MAX),
    titleFa: clampText(report.titleFa.trim() || 'گزارش بدون عنوان', BLUEPRINT_LIMITS.TITLE_MAX),
    summaryFa: clampText(report.summaryFa, BLUEPRINT_LIMITS.SUMMARY_MAX),
    templateId: sanitizeId(report.templateId || 'engineering_inspection', 'general').slice(0, BLUEPRINT_LIMITS.TEMPLATE_ID_MAX),
    templateName: clampText(report.templateName || 'گزارش عمومی', BLUEPRINT_LIMITS.TEMPLATE_NAME_MAX),
    status,
    transcript: clampText(report.transcript, BLUEPRINT_LIMITS.TRANSCRIPT_MAX),
    sectionsFa,
    detectedTerms,
    reviewSummary: clampText(report.reviewSummary, BLUEPRINT_LIMITS.REVIEW_SUMMARY_MAX),
    reviewItems,
    titleEn: clampText(report.titleEn, BLUEPRINT_LIMITS.TITLE_MAX),
    summaryEn: clampText(report.summaryEn, BLUEPRINT_LIMITS.SUMMARY_MAX),
    sectionsEn,
  };
}

export async function listUserReports(uid: string): Promise<ReportRecord[]> {
  const path = `users/${uid}/reports`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        referenceCode: String(data.referenceCode || ''),
        titleFa: String(data.titleFa || 'گزارش بدون عنوان'),
        summaryFa: String(data.summaryFa || ''),
        templateId: String(data.templateId || ''),
        templateName: String(data.templateName || ''),
        status: (data.status as ReportStatus) || 'draft',
        transcript: String(data.transcript || ''),
        sectionsFa: Array.isArray(data.sectionsFa) ? (data.sectionsFa as ReportRecord['sectionsFa']) : [],
        detectedTerms: Array.isArray(data.detectedTerms) ? (data.detectedTerms as string[]) : [],
        reviewSummary: String(data.reviewSummary || ''),
        reviewItems: Array.isArray(data.reviewItems) ? (data.reviewItems as ReportRecord['reviewItems']) : [],
        titleEn: String(data.titleEn || ''),
        summaryEn: String(data.summaryEn || ''),
        sectionsEn: Array.isArray(data.sectionsEn) ? (data.sectionsEn as ReportRecord['sectionsEn']) : [],
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserReport(
  uid: string,
  report: ReportRecord,
  isExisting: boolean,
  overrideStatus?: ReportStatus,
): Promise<ReportRecord> {
  const safeReportId = sanitizeId(report.id, `rpt_${Date.now()}`);
  const path = `users/${uid}/reports/${safeReportId}`;
  const docRef = doc(db, `users/${uid}/reports`, safeReportId);
  const sanitized = sanitizeReportPayload(
    { ...report, status: overrideStatus ?? report.status },
    uid,
  );

  try {
    if (isExisting) {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const currentStatus = snap.data().status as ReportStatus;
        if (currentStatus === 'finalized') {
          throw new Error('این گزارش نهایی و قفل شده است و امکان ویرایش مجدد ندارد.');
        }
        await updateDoc(docRef, {
          titleFa: sanitized.titleFa,
          summaryFa: sanitized.summaryFa,
          templateId: sanitized.templateId,
          templateName: sanitized.templateName,
          transcript: sanitized.transcript,
          sectionsFa: sanitized.sectionsFa,
          detectedTerms: sanitized.detectedTerms,
          reviewSummary: sanitized.reviewSummary,
          reviewItems: sanitized.reviewItems,
          titleEn: sanitized.titleEn,
          summaryEn: sanitized.summaryEn,
          sectionsEn: sanitized.sectionsEn,
          status: sanitized.status,
          updatedAt: serverTimestamp(),
        });
        return {
          ...report,
          ...sanitized,
          id: safeReportId,
          updatedAtMs: Date.now(),
        };
      }
    }

    // Create always starts with status 'draft'; if caller requested finalized/reviewed on brand-new doc,
    // create as draft first then update status to satisfy Firestore create invariant cleanly.
    const desiredStatus = sanitized.status;
    await setDoc(docRef, {
      ...sanitized,
      status: 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (desiredStatus !== 'draft') {
      await updateDoc(docRef, {
        status: desiredStatus,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...report,
      ...sanitized,
      id: safeReportId,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('نهایی و قفل')) {
      throw error;
    }
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteUserReport(uid: string, reportId: string): Promise<void> {
  const safeId = sanitizeId(reportId);
  const path = `users/${uid}/reports/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/reports`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listUserTemplates(uid: string): Promise<ReportTemplate[]> {
  const path = `users/${uid}/templates`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        isDefault: false,
        name: String(data.name || ''),
        domain: String(data.domain || ''),
        promptInstructions: String(data.promptInstructions || ''),
        vocabulary: Array.isArray(data.vocabulary) ? (data.vocabulary as string[]) : [],
        suggestedSections: Array.isArray(data.suggestedSections) ? (data.suggestedSections as string[]) : [],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserTemplate(uid: string, template: ReportTemplate): Promise<ReportTemplate> {
  const safeId = sanitizeId(template.id || `tpl_${Date.now()}`);
  const path = `users/${uid}/templates/${safeId}`;
  const docRef = doc(db, `users/${uid}/templates`, safeId);
  const payload = {
    ownerId: uid,
    name: clampText(template.name.trim(), BLUEPRINT_LIMITS.TEMPLATE_NAME_MAX),
    domain: clampText(template.domain.trim() || 'عمومی', BLUEPRINT_LIMITS.DOMAIN_MAX),
    promptInstructions: clampText(template.promptInstructions.trim(), BLUEPRINT_LIMITS.PROMPT_MAX),
    vocabulary: template.vocabulary
      .map((v) => clampText(v.trim(), 80))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.TERMS_MAX),
    suggestedSections: template.suggestedSections
      .map((s) => clampText(s.trim(), 120))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.SUGGESTED_SECTIONS_MAX),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        name: payload.name,
        domain: payload.domain,
        promptInstructions: payload.promptInstructions,
        vocabulary: payload.vocabulary,
        suggestedSections: payload.suggestedSections,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...payload, id: safeId, isDefault: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserTemplate(uid: string, templateId: string): Promise<void> {
  const safeId = sanitizeId(templateId);
  const path = `users/${uid}/templates/${safeId}`;
  try {
    await deleteDoc(doc(db, `users/${uid}/templates`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
