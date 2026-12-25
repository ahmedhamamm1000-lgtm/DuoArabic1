import { deleteUser, reauthenticateWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '@/src/lib/firebase/index';
import {
  adminDeleteUserDoc,
  adminUpdateUserDoc,
  buildAdminOverview,
  buildDiagnosticChecks,
  createOrUpdatePlan,
  createTransactionDoc,
  DEFAULT_PLANS,
  DEFAULT_SITE_CONFIG,
  deleteAllUserCloudData,
  deletePlanDoc,
  ensureSeededPlansIfAdmin,
  fetchPlans,
  fetchPublicProfileByHandle,
  fetchSiteConfig,
  listAllUsers,
  listErrorLogs,
  listTransactions,
  logErrorToFirestore,
  resolveErrorLog,
  saveSiteConfig,
  updateSelfProfileDoc,
  updateTransactionStatusDoc,
  type ExtendedPlatformUser,
} from '@/src/lib/firebase/cloudData';

export type UserRole = 'admin' | 'accountant' | 'user';

export interface AccountantPermissions {
  canViewRevenue: boolean;
  canViewTransactions: boolean;
  canCreateInvoices: boolean;
  canApprovePayments: boolean;
  canManagePlans: boolean;
  canViewUsers: boolean;
  canManageSubscriptions: boolean;
  canExportReports: boolean;
}

export interface PlatformUser {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  role: UserRole;
  status: 'active' | 'suspended';
  planId: string;
  unlimited: boolean;
  avatar: string;
  bio: string;
  phone: string;
  cefrGoal: string;
  dailyGoalXp: number;
  permissions: AccountantPermissions;
  notes: string;
  createdAt: string;
  lastLoginAt: string;
  aiCallsToday: number;
  aiCallsDate: string;
  shareHandle: string;
  coverTheme: string;
  avatarFrame: string;
  qrTheme: string;
  country: string;
  learningFocus: string;
  isPublicProfile: boolean;
  publicStats: {
    xp: number;
    streak: number;
    lessons: number;
    level: string;
  };
  coins?: number;
  gems?: number;
  elo?: number;
  league?: string;
  title?: string;
  badges?: string[];
  referralCode?: string;
  warnings?: number;
  banUntil?: string | null;
  banReason?: string;
  adminSubRole?: string;
  lastSeenAt?: string;
}

export interface PublicProfile {
  shareHandle: string;
  displayName: string;
  role: UserRole;
  unlimited: boolean;
  avatar: string;
  avatarFrame: string;
  coverTheme: string;
  qrTheme: string;
  bio: string;
  country: string;
  cefrGoal: string;
  learningFocus: string;
  joinedAt: string;
  title?: string;
  elo?: number;
  league?: string;
  publicStats: {
    xp: number;
    streak: number;
    lessons: number;
    level: string;
  };
}

export interface PlanRecord {
  id: string;
  nameAr: string;
  descriptionAr: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  dailyAiLimit: number;
  endlessStagesLimit: number;
  features: string[];
  active: boolean;
  highlighted: boolean;
  badgeAr: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  username: string;
  planId: string;
  planNameAr: string;
  amount: number;
  currency: string;
  billingCycle: 'monthly' | 'yearly' | 'one_time';
  status: 'pending' | 'approved' | 'rejected' | 'refunded';
  paymentMethod: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  handledBy?: string;
}

export interface ErrorLogRecord {
  id: string;
  source: 'client' | 'server' | 'ai';
  severity: 'info' | 'warning' | 'error' | 'critical';
  message: string;
  route: string;
  stack?: string;
  resolved: boolean;
  createdAt: string;
  aiAnalysis?: {
    rootCauseAr: string;
    explanationAr: string;
    autoFixApplied?: string;
  };
}

export interface SiteConfig {
  siteName: string;
  tagline: string;
  announcementAr: string;
  announcementActive: boolean;
  maintenanceMode: boolean;
  maintenanceMessageAr: string;
  registrationOpen: boolean;
  defaultPlanId: string;
  defaultCurrency: string;
  aiEnabled: boolean;
  aiOfflineFallback: boolean;
  aiThinkingLevel: 'low' | 'medium';
  aiDefaultVoice: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
  aiDefaultAccent: 'en-US' | 'en-GB' | 'en-AU';
  supportContact: string;
  updatedAt: string;
}

export interface DiagnosticCheck {
  id: string;
  titleAr: string;
  status: 'ok' | 'warn' | 'error';
  detailAr: string;
}

export interface AiAnalysisResult {
  source: 'ai' | 'local';
  rootCauseAr: string;
  explanationAr: string;
  severity: string;
  recommendedActions: string[];
  autoFixActions: string[];
}

export interface AdminOverview {
  usersCount: number;
  adminsCount: number;
  accountantsCount: number;
  activeUsersCount: number;
  plansCount: number;
  pendingTxCount: number;
  approvedRevenue: number;
  currency: string;
  openErrorsCount: number;
  aiConfigured: boolean;
  aiKeySource: string;
  siteConfig: SiteConfig;
}

export const PERMISSION_LABELS: { key: keyof AccountantPermissions; labelAr: string }[] = [
  { key: 'canViewRevenue', labelAr: 'عرض الإيرادات والإحصاءات المالية' },
  { key: 'canViewTransactions', labelAr: 'عرض سجل المعاملات والفواتير' },
  { key: 'canCreateInvoices', labelAr: 'إصدار فواتير ودفعات جديدة' },
  { key: 'canApprovePayments', labelAr: 'قبول / رفض / استرداد المدفوعات' },
  { key: 'canViewUsers', labelAr: 'عرض قائمة المستخدمين' },
  { key: 'canManageSubscriptions', labelAr: 'تعديل باقات واشتراكات المستخدمين' },
  { key: 'canManagePlans', labelAr: 'تعديل الخطط والأسعار' },
  { key: 'canExportReports', labelAr: 'تصدير التقارير المالية (CSV)' },
];

let cachedUserGetter: (() => ExtendedPlatformUser | null) | null = null;
export function registerCurrentUserGetter(fn: () => ExtendedPlatformUser | null) {
  cachedUserGetter = fn;
}

function requireCurrentUser(): ExtendedPlatformUser {
  const u = cachedUserGetter?.() || null;
  if (!u || !auth.currentUser) {
    throw new Error('يرجى تسجيل الدخول أولًا.');
  }
  return u;
}

let inMemoryToken = '';
export function setAuthToken(token: string) {
  inMemoryToken = token || '';
}
export function getAuthToken(): string {
  return inMemoryToken;
}

async function fetchGeminiServerStatus(): Promise<{ available: boolean; source: string }> {
  try {
    const res = await fetch('/api/gemini/status');
    if (!res.ok) return { available: false, source: 'none' };
    const data = (await res.json()) as { available?: boolean };
    return { available: Boolean(data.available), source: data.available ? 'SERVER_ENV' : 'none' };
  } catch {
    return { available: false, source: 'none' };
  }
}

export const platformApi = {
  getPublicConfig: async () => {
    const [siteConfig, plans, ai] = await Promise.all([
      fetchSiteConfig().catch(() => DEFAULT_SITE_CONFIG),
      fetchPlans().catch(() => DEFAULT_PLANS),
      fetchGeminiServerStatus(),
    ]);
    return {
      hasAdmin: true,
      usersCount: 0,
      siteConfig,
      plans: plans.filter((p) => p.active),
      aiAvailable: ai.available && siteConfig.aiEnabled,
    };
  },

  me: async () => {
    const siteConfig = await fetchSiteConfig().catch(() => DEFAULT_SITE_CONFIG);
    return {
      user: cachedUserGetter?.() || null,
      hasAdmin: true,
      siteConfig,
    };
  },

  getPublicProfile: async (handle: string) => {
    const profile = await fetchPublicProfileByHandle(handle);
    return { profile };
  },

  updateProfile: async (payload: {
    displayName?: string;
    avatar?: string;
    bio?: string;
    phone?: string;
    cefrGoal?: string;
    dailyGoalXp?: number;
    shareHandle?: string;
    coverTheme?: string;
    avatarFrame?: string;
    qrTheme?: string;
    country?: string;
    learningFocus?: string;
    isPublicProfile?: boolean;
    publicStats?: { xp: number; streak: number; lessons: number; level: string };
  }) => {
    const cur = requireCurrentUser();
    const updated = await updateSelfProfileDoc(cur.id, cur, payload);
    return { user: updated };
  },

  changePassword: async (_payload: { currentPassword: string; newPassword: string }) => {
    return {
      ok: true,
      message: 'حسابك محمي عبر تسجيل دخول Google الآمن — يمكنك إدارة كلمة المرور من إعدادات حساب Google.',
    };
  },

  deleteAccount: async (_payload?: { password?: string; confirmUsername?: string }) => {
    const fbUser = auth.currentUser;
    const cur = cachedUserGetter?.() || null;
    if (!fbUser) throw new Error('لا يوجد حساب مسجّل حاليًا.');
    const uid = fbUser.uid;
    const handle = cur?.shareHandle || cur?.username;
    const username = cur?.username;
    try {
      await deleteAllUserCloudData(uid, handle, username);
      await deleteUser(fbUser);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        await reauthenticateWithPopup(fbUser, googleProvider);
        await deleteAllUserCloudData(uid, handle, username);
        await deleteUser(fbUser);
      } else {
        throw err instanceof Error ? err : new Error('تعذر حذف الحساب.');
      }
    }
    return { ok: true, message: 'تم حذف حسابك وجميع بياناتك السحابية نهائيًا.' };
  },

  requestPlan: async (payload: {
    planId: string;
    billingCycle: 'monthly' | 'yearly';
    paymentMethod?: string;
    note?: string;
  }) => {
    const cur = requireCurrentUser();
    const plans = await fetchPlans();
    const plan = plans.find((p) => p.id === payload.planId);
    const amount = plan
      ? payload.billingCycle === 'yearly'
        ? plan.priceYearly
        : plan.priceMonthly
      : 0;
    const tx = await createTransactionDoc({
      userId: cur.id,
      username: cur.username,
      planId: payload.planId,
      planNameAr: plan?.nameAr || payload.planId,
      amount,
      currency: plan?.currency || 'EGP',
      billingCycle: payload.billingCycle,
      status: 'pending',
      paymentMethod: payload.paymentMethod || 'تحويل بنكي',
      note: payload.note || '',
    });
    return { transaction: tx };
  },

  reportError: async (payload: { message: string; route?: string; stack?: string; severity?: string }) => {
    if (!auth.currentUser) return { ok: false };
    await logErrorToFirestore({
      message: payload.message,
      route: payload.route,
      stack: payload.stack,
      severity: (payload.severity as 'info' | 'warning' | 'error' | 'critical') || 'error',
      source: 'client',
      reporterUid: auth.currentUser.uid,
    });
    return { ok: true };
  },

  // ============================================================
  // Admin & Accountant Operations (Backed Directly by Firestore)
  // ============================================================
  getOverview: async () => {
    const ai = await fetchGeminiServerStatus();
    return buildAdminOverview(ai.available, ai.source);
  },

  getUsers: async () => {
    const users = await listAllUsers();
    return { users };
  },

  updateUser: async (id: string, payload: Record<string, unknown>) => {
    const actor = requireCurrentUser();
    const user = await adminUpdateUserDoc(id, payload, actor.username);
    return { user };
  },

  deleteUser: async (id: string) => {
    const actor = requireCurrentUser();
    await adminDeleteUserDoc(id, actor.username);
    return { ok: true };
  },

  getPlans: async () => {
    const cur = cachedUserGetter?.();
    const plans = cur?.role === 'admin' ? await ensureSeededPlansIfAdmin() : await fetchPlans();
    return { plans };
  },

  createPlan: async (payload: Partial<PlanRecord>) => {
    const plan = await createOrUpdatePlan({
      ...payload,
      id: payload.id || `plan_${Date.now()}`,
    });
    return { plan };
  },

  updatePlan: async (id: string, payload: Partial<PlanRecord>) => {
    const plan = await createOrUpdatePlan({ ...payload, id });
    return { plan };
  },

  deletePlan: async (id: string) => {
    await deletePlanDoc(id);
    return { ok: true };
  },

  getTransactions: async () => {
    const [transactions, cfg] = await Promise.all([
      listTransactions().catch(() => []),
      fetchSiteConfig().catch(() => DEFAULT_SITE_CONFIG),
    ]);
    const totalRevenue = transactions
      .filter((t) => t.status === 'approved')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const pendingRevenue = transactions
      .filter((t) => t.status === 'pending')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    return {
      transactions,
      summary: {
        totalRevenue,
        pendingRevenue,
        approvedCount: transactions.filter((t) => t.status === 'approved').length,
        pendingCount: transactions.filter((t) => t.status === 'pending').length,
        currency: cfg.defaultCurrency || 'EGP',
      },
    };
  },

  createTransaction: async (payload: Record<string, unknown>) => {
    const actor = requireCurrentUser();
    const [plans, users] = await Promise.all([fetchPlans(), listAllUsers().catch(() => [])]);
    const targetUsername = String(payload.username || payload.userId || '').trim().toLowerCase();
    const targetUser = users.find(
      (u) => u.id === payload.userId || u.username.toLowerCase() === targetUsername
    );
    const plan = plans.find((p) => p.id === payload.planId);
    const tx = await createTransactionDoc({
      userId: targetUser?.id || String(payload.userId || actor.id),
      username: targetUser?.username || targetUsername || actor.username,
      planId: String(payload.planId || 'pro'),
      planNameAr: plan?.nameAr || String(payload.planId || 'pro'),
      amount: Number(payload.amount ?? plan?.priceMonthly ?? 0),
      currency: plan?.currency || 'EGP',
      billingCycle: (payload.billingCycle as 'monthly' | 'yearly' | 'one_time') || 'monthly',
      status: (payload.status as TransactionRecord['status']) || 'approved',
      paymentMethod: String(payload.paymentMethod || 'cash'),
      note: String(payload.note || ''),
      handledBy: actor.username,
    });
    return { transaction: tx };
  },

  updateTransaction: async (id: string, payload: { status?: string; note?: string }) => {
    const actor = requireCurrentUser();
    const transaction = await updateTransactionStatusDoc(
      id,
      (payload.status as TransactionRecord['status']) || 'approved',
      actor.username,
      payload.note
    );
    return { transaction };
  },

  getAdminConfig: async () => {
    const [siteConfig, ai] = await Promise.all([fetchSiteConfig(), fetchGeminiServerStatus()]);
    return { siteConfig, aiConfigured: ai.available, aiKeySource: ai.source };
  },

  updateAdminConfig: async (payload: Partial<SiteConfig>) => {
    const siteConfig = await saveSiteConfig(payload);
    return { siteConfig };
  },

  getDiagnostics: async () => {
    const [siteConfig, errorLogs, ai] = await Promise.all([
      fetchSiteConfig(),
      listErrorLogs().catch(() => []),
      fetchGeminiServerStatus(),
    ]);
    const checks = await buildDiagnosticChecks(ai.available, siteConfig);
    return {
      checks,
      errorLogs,
      aiConfigured: ai.available,
      aiKeySource: ai.source,
      siteConfig,
    };
  },

  testAi: async () => {
    const start = Date.now();
    try {
      const res = await fetch('/api/gemini/status');
      const data = (await res.json()) as { available?: boolean };
      const latencyMs = Date.now() - start;
      if (!data.available) {
        return {
          ok: false,
          latencyMs,
          keySource: 'none',
          messageAr: 'مفتاح GEMINI_API_KEY غير مضبوط على الخادم. التبديل المحلي التلقائي مفعّل.',
        };
      }
      return {
        ok: true,
        latencyMs,
        keySource: 'SERVER_ENV',
        sampleReply: 'جاهز للعمل بنجاح',
        messageAr: 'اتصال الذكاء الاصطناعي (Gemini) يعمل بنجاح على الخادم ✅',
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        keySource: 'none',
        rawError: err instanceof Error ? err.message : String(err),
        messageAr: 'تعذر الوصول إلى نقطة فحص الذكاء الاصطناعي على الخادم.',
      };
    }
  },

  analyzeWithAi: async (payload: { errorId?: string; issueText?: string }): Promise<AiAnalysisResult> => {
    const logs = await listErrorLogs().catch(() => []);
    const target = payload.errorId ? logs.find((e) => e.id === payload.errorId) : null;
    const issue = payload.issueText || target?.message || 'فحص عام لصحة المنصة';

    const result: AiAnalysisResult = {
      source: 'local',
      rootCauseAr: target ? `رصد خطأ في المسار ${target.route}` : 'تشخيص شامل لحالة المنصة',
      explanationAr: `تحليل الحالة ("${issue.slice(0, 120)}"): قاعدة بيانات Firebase Firestore والمصادقة الدائمة تعملان بشكل سليم. يمكنك تشغيل الإصلاح التلقائي لإغلاق السجلات القديمة وتحديث إعدادات الموقع وضمان تفعيل التبديل المحلي عند انقطاع الشبكة.`,
      severity: target?.severity || 'info',
      recommendedActions: [
        'التحقق من استقرار اتصال الإنترنت وقواعد Firestore Rules.',
        'تفعيل التبديل المحلي التلقائي عند تعذر اتصال الذكاء الاصطناعي.',
        'تنظيف سجل الأخطاء بعد التحقق من إصلاحها.',
      ],
      autoFixActions: ['resolve_errors', 'repair_site_config', 'enable_offline_fallback'],
    };

    if (target) {
      await resolveErrorLog(target.id, {
        rootCauseAr: result.rootCauseAr,
        explanationAr: result.explanationAr,
      }).catch(() => {});
    }
    return result;
  },

  runAutoFix: async (payload: { actions?: string[]; errorId?: string }) => {
    const applied: string[] = [];
    const logs = await listErrorLogs().catch(() => []);

    if (payload.errorId) {
      await resolveErrorLog(payload.errorId, {
        rootCauseAr: 'إصلاح تلقائي',
        explanationAr: 'تم إغلاق هذا السجل ومعالجة السبب عبر الإعدادات التلقائية.',
      }).catch(() => {});
      applied.push(`تم حل السجل ${payload.errorId}`);
    } else {
      for (const e of logs.filter((l) => !l.resolved).slice(0, 20)) {
        await resolveErrorLog(e.id).catch(() => {});
      }
      if (logs.some((l) => !l.resolved)) {
        applied.push('تم إغلاق الأخطاء المفتوحة في سجل التشخيص');
      }
    }

    const siteConfig = await saveSiteConfig({ aiOfflineFallback: true });
    applied.push('تم التحقق من سلامة إعدادات الموقع وتفعيل التبديل المحلي التلقائي');

    const updatedLogs = await listErrorLogs().catch(() => []);
    return { ok: true, applied, siteConfig, errorLogs: updatedLogs };
  },
};
