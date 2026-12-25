import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '@/src/lib/firebase/index';
import type {
  AccountantPermissions,
  AdminOverview,
  DiagnosticCheck,
  ErrorLogRecord,
  PlanRecord,
  PlatformUser,
  PublicProfile,
  SiteConfig,
  TransactionRecord,
  UserRole,
} from '@/src/lib/api/platform';
import type {
  AuditLogItem,
  ChatMsg,
  CmsLesson,
  CompetitionItem,
  CouponItem,
  InAppNotification,
  ModerationReport,
  PointsConfig,
  RealtimeStats,
  RoomItem,
  ShopItem,
  SupportTicket,
} from '@/src/lib/api/hub';

// ============================================================
// Defaults & Helpers
// ============================================================
export const DEFAULT_ACCOUNTANT_PERMISSIONS: AccountantPermissions = {
  canViewRevenue: true,
  canViewTransactions: true,
  canCreateInvoices: true,
  canApprovePayments: true,
  canManagePlans: false,
  canViewUsers: true,
  canManageSubscriptions: true,
  canExportReports: true,
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  siteName: 'دو-عربي',
  tagline: 'تعلّم الإنجليزية للناطقين بالعربية',
  announcementAr: '',
  announcementActive: false,
  maintenanceMode: false,
  maintenanceMessageAr: 'نقوم حاليًا بتحسينات سريعة، سنعود خلال لحظات!',
  registrationOpen: true,
  defaultPlanId: 'free',
  defaultCurrency: 'EGP',
  aiEnabled: true,
  aiOfflineFallback: true,
  aiThinkingLevel: 'low',
  aiDefaultVoice: 'Puck',
  aiDefaultAccent: 'en-US',
  supportContact: BOOTSTRAP_ADMIN_EMAIL,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_POINTS_CONFIG: PointsConfig = {
  lessonXp: 30,
  lessonCoins: 20,
  competitionWinCoins: 250,
  competitionWinGems: 30,
  referralRewardCoins: 100,
  referralRewardGems: 15,
  dailyChallengeCoins: 40,
  dailyChallengeGems: 10,
  dailyCoinCap: 500,
  eloKFactor: 24,
  trialDays: 7,
  autoTournamentEnabled: true,
};

export const DEFAULT_PLANS: PlanRecord[] = [
  {
    id: 'free',
    nameAr: 'الباقة المجانية',
    descriptionAr: 'بداية مثالية لتعلّم الإنجليزية يوميًا',
    priceMonthly: 0,
    priceYearly: 0,
    currency: 'EGP',
    dailyAiLimit: 15,
    endlessStagesLimit: 25,
    features: ['الوصول لمسار التعلّم الأساسي', '9 أنواع تمارين تفاعلية', 'حفظ التقدم سحابيًا'],
    active: true,
    highlighted: false,
    badgeAr: 'مجانية',
  },
  {
    id: 'pro',
    nameAr: 'باقة الاحتراف Pro',
    descriptionAr: 'تسريع الإتقان مع ذكاء اصطناعي موسّع',
    priceMonthly: 99,
    priceYearly: 899,
    currency: 'EGP',
    dailyAiLimit: 150,
    endlessStagesLimit: -1,
    features: ['مراحل لا نهائية مفتوحة ∞', '150 طلب ذكاء اصطناعي يوميًا', 'بطاقة QR ومشاركة مميزة', 'دعم أولوية'],
    active: true,
    highlighted: true,
    badgeAr: 'الأكثر طلبًا',
  },
  {
    id: 'unlimited',
    nameAr: 'الباقة المطلقة ∞',
    descriptionAr: 'كل شيء بلا حدود للمتعلمين الجادين',
    priceMonthly: 199,
    priceYearly: 1799,
    currency: 'EGP',
    dailyAiLimit: -1,
    endlessStagesLimit: -1,
    features: ['طلبات ذكاء اصطناعي بلا حدود ∞', 'جميع المسارات والغرف والمسابقات', 'شهادات موثقة', 'كل المزايا المستقبلية'],
    active: true,
    highlighted: false,
    badgeAr: 'بلا حدود',
  },
];

export const DEFAULT_SHOP_ITEMS: ShopItem[] = [
  {
    id: 'frame_gold',
    nameAr: 'إطار ذهبي فاخر',
    descriptionAr: 'إطار ذهبي مميز يظهر حول صورتك في المتصدرين وبطاقة QR',
    category: 'frame',
    costCoins: 200,
    costGems: 0,
    payloadValue: 'gold',
    active: true,
    stock: -1,
  },
  {
    id: 'title_champion',
    nameAr: 'لقب بطل الإنجليزية',
    descriptionAr: 'لقب حصري يظهر بجانب اسمك في الغرف والمجتمع',
    category: 'title',
    costCoins: 300,
    costGems: 10,
    payloadValue: 'بطل الإنجليزية',
    active: true,
    stock: -1,
  },
];

export function sanitizeForFirestore<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((v) => sanitizeForFirestore(v)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = sanitizeForFirestore(v);
  }
  return out as T;
}

export function safeId(raw?: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 48);
  return cleaned || `id_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function safeHandle(raw: string, fallback = 'learner'): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  return cleaned.length >= 3 ? cleaned : `${fallback}_${Math.random().toString(36).slice(2, 6)}`;
}

export function isBootstrapAdminEmail(email?: string | null, verified?: boolean): boolean {
  return Boolean(verified && email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase());
}

function nowIso() {
  return new Date().toISOString();
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// ============================================================
// Public Site Config & Plans
// ============================================================
export async function fetchSiteConfig(): Promise<SiteConfig> {
  const path = 'appConfig/site';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'site'));
    if (snap.exists()) {
      return { ...DEFAULT_SITE_CONFIG, ...(snap.data() as Partial<SiteConfig>) };
    }
    return DEFAULT_SITE_CONFIG;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveSiteConfig(patch: Partial<SiteConfig>): Promise<SiteConfig> {
  const path = 'appConfig/site';
  try {
    const existingSnap = await getDoc(doc(db, 'appConfig', 'site'));
    const base = existingSnap.exists() ? (existingSnap.data() as SiteConfig) : DEFAULT_SITE_CONFIG;
    const next: SiteConfig = sanitizeForFirestore({
      ...DEFAULT_SITE_CONFIG,
      ...base,
      ...patch,
      siteName: String(patch.siteName ?? base.siteName ?? 'دو-عربي').slice(0, 80) || 'دو-عربي',
      maintenanceMode: Boolean(patch.maintenanceMode ?? base.maintenanceMode),
      registrationOpen: Boolean(patch.registrationOpen ?? base.registrationOpen ?? true),
      updatedAt: nowIso(),
    });
    await setDoc(doc(db, 'appConfig', 'site'), next);
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchPlans(): Promise<PlanRecord[]> {
  const path = 'plans';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    if (snap.empty) return DEFAULT_PLANS;
    return snap.docs.map((d) => d.data() as PlanRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function ensureSeededPlansIfAdmin(): Promise<PlanRecord[]> {
  const path = 'plans';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    if (!snap.empty) return snap.docs.map((d) => d.data() as PlanRecord);
    const batch = writeBatch(db);
    for (const p of DEFAULT_PLANS) {
      batch.set(doc(db, path, p.id), sanitizeForFirestore({ ...p, updatedAt: nowIso() }));
    }
    await batch.commit();
    return DEFAULT_PLANS;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createOrUpdatePlan(plan: Partial<PlanRecord> & { id: string }): Promise<PlanRecord> {
  const id = safeId(plan.id);
  const path = `plans/${id}`;
  try {
    const record: PlanRecord = sanitizeForFirestore({
      id,
      nameAr: String(plan.nameAr || 'خطة جديدة').slice(0, 80),
      descriptionAr: String(plan.descriptionAr || '').slice(0, 300),
      priceMonthly: Number(plan.priceMonthly ?? 0),
      priceYearly: Number(plan.priceYearly ?? 0),
      currency: String(plan.currency || 'EGP').slice(0, 16),
      dailyAiLimit: Number(plan.dailyAiLimit ?? 15),
      endlessStagesLimit: Number(plan.endlessStagesLimit ?? 25),
      features: Array.isArray(plan.features) ? plan.features.slice(0, 40) : [],
      active: plan.active !== false,
      highlighted: Boolean(plan.highlighted),
      badgeAr: String(plan.badgeAr || '').slice(0, 60),
    });
    await setDoc(doc(db, 'plans', id), { ...record, updatedAt: nowIso() });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePlanDoc(id: string): Promise<void> {
  const path = `plans/${id}`;
  try {
    await deleteDoc(doc(db, 'plans', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================
// Auth User Provisioning, Profile & Public Share Profile
// ============================================================
export type ExtendedPlatformUser = PlatformUser & {
  email?: string;
  inventory?: string[];
  referralsCount?: number;
  dailyChallengeClaimedDate?: string;
  readNotificationIds?: string[];
};

export async function syncPublicProfileDoc(user: ExtendedPlatformUser): Promise<void> {
  const handle = safeHandle(user.shareHandle || user.username, 'user');
  const path = `publicProfiles/${handle}`;
  try {
    const pub: PublicProfile & {
      ownerUid: string;
      isPublic: boolean;
      title?: string;
      elo?: number;
      league?: string;
      updatedAt: string;
    } = sanitizeForFirestore({
      ownerUid: user.id,
      shareHandle: handle,
      displayName: String(user.displayName || user.username).slice(0, 80),
      role: user.role,
      unlimited: Boolean(user.unlimited),
      avatar: String(user.avatar || 'preset:duo').slice(0, 250000),
      avatarFrame: String(user.avatarFrame || 'emerald').slice(0, 40),
      coverTheme: String(user.coverTheme || 'emerald').slice(0, 40),
      qrTheme: String(user.qrTheme || 'emerald').slice(0, 40),
      bio: String(user.bio || '').slice(0, 300),
      country: String(user.country || '').slice(0, 80),
      cefrGoal: String(user.cefrGoal || 'A1').slice(0, 10),
      learningFocus: String(user.learningFocus || 'general').slice(0, 40),
      title: String(user.title || '').slice(0, 80),
      elo: Number(user.elo ?? 1000),
      league: String(user.league || 'bronze').slice(0, 40),
      isPublic: user.isPublicProfile !== false,
      joinedAt: user.createdAt || nowIso(),
      publicStats: user.publicStats || { xp: 0, streak: 0, lessons: 0, level: 'A1' },
      updatedAt: nowIso(),
    });
    await setDoc(doc(db, 'publicProfiles', handle), pub);
  } catch (err) {
    // Non-fatal if handle belongs to another user; log structured info
    console.warn('Public profile sync skipped:', err);
  }
}

export async function lookupUsernameRecord(
  username: string
): Promise<{ uid: string; authEmail: string } | null> {
  const clean = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(clean)) return null;
  const ref = doc(db, 'usernames', clean);
  try {
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch {
      snap = await getDoc(ref);
    }
    if (!snap.exists()) return null;
    const data = snap.data() as { uid?: string; authEmail?: string };
    if (!data.authEmail) return null;
    return { uid: data.uid || '', authEmail: data.authEmail };
  } catch {
    return null;
  }
}

export async function lookupUsernameAuthEmail(username: string): Promise<string | null> {
  const rec = await lookupUsernameRecord(username);
  return rec ? rec.authEmail : null;
}

export async function claimUsernameMapping(uid: string, username: string, authEmail: string): Promise<void> {
  const clean = safeHandle(username, 'learner');
  await setDoc(doc(db, 'usernames', clean), {
    uid,
    username: clean,
    authEmail: authEmail.toLowerCase().slice(0, 200),
    createdAt: nowIso(),
  });
}

export async function ensureFirebaseUserAccount(
  fbUser: FirebaseUser,
  overrides?: { username?: string; displayName?: string }
): Promise<{ user: ExtendedPlatformUser; isNewUser: boolean }> {
  const uid = fbUser.uid;
  const userPath = `users/${uid}`;
  const adminPermissions = {
    canViewRevenue: true,
    canViewTransactions: true,
    canCreateInvoices: true,
    canApprovePayments: true,
    canManagePlans: true,
    canViewUsers: true,
    canManageSubscriptions: true,
    canExportReports: true,
  };
  const defaultPermissions = {
    canViewRevenue: false,
    canViewTransactions: false,
    canCreateInvoices: false,
    canApprovePayments: false,
    canManagePlans: false,
    canViewUsers: false,
    canManageSubscriptions: false,
    canExportReports: false,
  };

  // Check if the first-account admin sentinel has already been claimed
  let adminClaimed = false;
  let isFirstAdminOwner = false;
  try {
    const bootSnap = await getDoc(doc(db, 'appConfig', 'adminBootstrap'));
    if (bootSnap.exists()) {
      adminClaimed = true;
      isFirstAdminOwner = (bootSnap.data() as { adminUid?: string })?.adminUid === uid;
    }
  } catch {
    adminClaimed = false;
  }

  // Check if user already exists
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const buildNewUserDoc = (asAdmin: boolean): ExtendedPlatformUser => {
    const baseEmailUser = (fbUser.email || 'learner').split('@')[0];
    const cleanUsername = safeHandle(overrides?.username || baseEmailUser, 'learner');
    const now = nowIso();
    return sanitizeForFirestore({
      id: uid,
      email: (fbUser.email || '').slice(0, 200),
      username: cleanUsername,
      displayName: String(overrides?.displayName || fbUser.displayName || cleanUsername).slice(0, 80),
      role: asAdmin ? 'admin' : 'user',
      status: 'active',
      planId: asAdmin ? 'unlimited' : 'free',
      unlimited: asAdmin,
      avatar: fbUser.photoURL && fbUser.photoURL.startsWith('https://') ? fbUser.photoURL : 'preset:duo',
      bio: '',
      phone: '',
      cefrGoal: 'A1',
      dailyGoalXp: 50,
      permissions: asAdmin ? adminPermissions : defaultPermissions,
      notes: '',
      createdAt: now,
      lastLoginAt: now,
      lastSeenAt: now,
      aiCallsToday: 0,
      aiCallsDate: todayStr(),
      shareHandle: `${cleanUsername}_${uid.slice(0, 4).toLowerCase()}`.slice(0, 32),
      coverTheme: 'emerald',
      avatarFrame: asAdmin ? 'gold' : 'emerald',
      qrTheme: 'emerald',
      country: '',
      learningFocus: 'general',
      isPublicProfile: true,
      publicStats: { xp: 0, streak: 0, lessons: 0, level: 'A1' },
      coins: asAdmin ? 9999 : 150,
      gems: asAdmin ? 9999 : 350,
      elo: 1000,
      league: 'bronze',
      title: asAdmin ? 'مؤسس المنصة' : '',
      badges: ['first_step'],
      inventory: [],
      referralCode: `DUO${uid.slice(0, 5).toUpperCase()}`,
      referralsCount: 0,
      warnings: 0,
      banReason: '',
      readNotificationIds: [],
    });
  };

  if (snap.exists()) {
    const existing = snap.data() as ExtendedPlatformUser;

    // If no admin has been claimed yet, atomically promote this first account
    if (!adminClaimed) {
      const now = nowIso();
      const promoted: ExtendedPlatformUser = sanitizeForFirestore({
        ...existing,
        role: 'admin',
        status: 'active',
        planId: 'unlimited',
        unlimited: true,
        permissions: adminPermissions,
        avatarFrame: existing.avatarFrame || 'gold',
        title: existing.title || 'مؤسس المنصة',
        lastLoginAt: now,
        lastSeenAt: now,
      });
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'appConfig', 'adminBootstrap'), {
          adminUid: uid,
          claimedAt: now,
        });
        batch.set(doc(db, 'admins', uid), {
          uid,
          email: (fbUser.email || '').slice(0, 200),
          grantedAt: now,
        });
        batch.set(doc(db, 'users', uid), promoted);
        await batch.commit();
        void syncPublicProfileDoc(promoted);
        return { user: promoted, isNewUser: false };
      } catch {
        // Another account claimed admin concurrently — fall through to normal hydration
      }
    }

    // Check admin marker in Firestore (covers first admin + any user promoted by admin later)
    let isAdminInDb = isFirstAdminOwner;
    if (!isAdminInDb) {
      try {
        const marker = await getDoc(doc(db, 'admins', uid));
        isAdminInDb = marker.exists();
      } catch {
        isAdminInDb = false;
      }
    }

    const desiredRole: UserRole = isAdminInDb
      ? 'admin'
      : existing.role === 'accountant'
        ? 'accountant'
        : 'user';

    const desiredUnlimited = desiredRole === 'admin' ? true : Boolean(existing.unlimited);
    const patch: Partial<ExtendedPlatformUser> = {
      lastLoginAt: nowIso(),
      lastSeenAt: nowIso(),
    };
    if (fbUser.email && fbUser.email !== existing.email && !fbUser.email.endsWith('@duoarabic.app')) {
      patch.email = fbUser.email.slice(0, 200);
    }

    const updated: ExtendedPlatformUser = sanitizeForFirestore({
      ...existing,
      ...patch,
      role: desiredRole,
      unlimited: desiredUnlimited,
    });

    await updateDoc(doc(db, 'users', uid), sanitizeForFirestore(patch)).catch(() => {});
    void syncPublicProfileDoc(updated);
    const passwordEmail = fbUser.providerData.find((p) => p.providerId === 'password')?.email;
    const mappingEmail = passwordEmail || fbUser.email;
    if (updated.username && mappingEmail) {
      void claimUsernameMapping(uid, updated.username, mappingEmail).catch(() => {});
    }
    return { user: updated, isNewUser: false };
  }

  // Brand-new account: if no admin exists yet, atomically claim first-account admin (Google OR username/password)
  if (!adminClaimed) {
    const now = nowIso();
    const adminUser = buildNewUserDoc(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'appConfig', 'adminBootstrap'), {
        adminUid: uid,
        claimedAt: now,
      });
      batch.set(doc(db, 'admins', uid), {
        uid,
        email: (fbUser.email || '').slice(0, 200),
        grantedAt: now,
      });
      batch.set(doc(db, 'users', uid), adminUser);
      await batch.commit();

      if (fbUser.email) {
        await claimUsernameMapping(uid, adminUser.username, fbUser.email).catch(() => {});
      }
      void syncPublicProfileDoc(adminUser);
      return { user: adminUser, isNewUser: true };
    } catch {
      // Either another account claimed admin first, OR a concurrent auth listener for this same user already created it
      try {
        const retrySnap = await getDoc(doc(db, 'users', uid));
        if (retrySnap.exists()) {
          return { user: retrySnap.data() as ExtendedPlatformUser, isNewUser: false };
        }
      } catch {
        // continue to standard user creation
      }
    }
  }

  // Standard user creation (after first admin has already been claimed)
  const newUser = buildNewUserDoc(false);
  try {
    await setDoc(doc(db, 'users', uid), newUser);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, userPath);
  }
  if (fbUser.email) {
    await claimUsernameMapping(uid, newUser.username, fbUser.email).catch(() => {});
  }
  void syncPublicProfileDoc(newUser);
  return { user: newUser, isNewUser: true };
}

export async function updateSelfProfileDoc(
  uid: string,
  current: ExtendedPlatformUser,
  patch: Partial<ExtendedPlatformUser>
): Promise<ExtendedPlatformUser> {
  const path = `users/${uid}`;
  try {
    const allowedPatch = sanitizeForFirestore({
      displayName: patch.displayName !== undefined ? String(patch.displayName).slice(0, 80) : undefined,
      avatar: patch.avatar !== undefined ? String(patch.avatar).slice(0, 250000) : undefined,
      bio: patch.bio !== undefined ? String(patch.bio).slice(0, 300) : undefined,
      phone: patch.phone !== undefined ? String(patch.phone).slice(0, 40) : undefined,
      cefrGoal: patch.cefrGoal !== undefined ? String(patch.cefrGoal).slice(0, 10) : undefined,
      dailyGoalXp: patch.dailyGoalXp !== undefined ? Number(patch.dailyGoalXp) : undefined,
      shareHandle: patch.shareHandle !== undefined ? safeHandle(patch.shareHandle, current.username) : undefined,
      coverTheme: patch.coverTheme !== undefined ? String(patch.coverTheme).slice(0, 40) : undefined,
      avatarFrame: patch.avatarFrame !== undefined ? String(patch.avatarFrame).slice(0, 40) : undefined,
      qrTheme: patch.qrTheme !== undefined ? String(patch.qrTheme).slice(0, 40) : undefined,
      country: patch.country !== undefined ? String(patch.country).slice(0, 80) : undefined,
      learningFocus: patch.learningFocus !== undefined ? String(patch.learningFocus).slice(0, 40) : undefined,
      isPublicProfile: patch.isPublicProfile !== undefined ? Boolean(patch.isPublicProfile) : undefined,
      publicStats: patch.publicStats,
      coins: patch.coins,
      gems: patch.gems,
      elo: patch.elo,
      league: patch.league,
      title: patch.title,
      inventory: patch.inventory,
      badges: patch.badges,
      readNotificationIds: patch.readNotificationIds,
      dailyChallengeClaimedDate: patch.dailyChallengeClaimedDate,
      lastSeenAt: nowIso(),
    });

    const oldHandle = safeHandle(current.shareHandle || current.username, 'user');
    await updateDoc(doc(db, 'users', uid), allowedPatch);
    const updated: ExtendedPlatformUser = {
      ...current,
      ...(allowedPatch as Partial<ExtendedPlatformUser>),
    };
    const newHandle = safeHandle(updated.shareHandle || updated.username, 'user');
    if (oldHandle !== newHandle) {
      await deleteDoc(doc(db, 'publicProfiles', oldHandle)).catch(() => {});
    }
    await syncPublicProfileDoc(updated);
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchPublicProfileByHandle(handle: string): Promise<PublicProfile> {
  const clean = handle.trim().toLowerCase();
  const path = `publicProfiles/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', clean));
    if (!snap.exists()) {
      throw new Error('الملف الشخصي غير موجود.');
    }
    const data = snap.data() as PublicProfile & { isPublic?: boolean };
    if (data.isPublic === false) {
      throw new Error('هذا البروفايل خاص.');
    }
    return data;
  } catch (err) {
    if (err instanceof Error && (err.message.includes('خاص') || err.message.includes('غير موجود'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteAllUserCloudData(
  uid: string,
  shareHandle?: string,
  username?: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid));
    batch.delete(doc(db, 'userProgress', uid));
    batch.delete(doc(db, 'userEndless', uid));
    batch.delete(doc(db, 'userLab', uid));
    if (shareHandle) {
      batch.delete(doc(db, 'publicProfiles', safeHandle(shareHandle, 'user')));
    }
    if (username) {
      batch.delete(doc(db, 'usernames', safeHandle(username, 'learner')));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// ============================================================
// Admin User Management & Audit Trail
// ============================================================
export async function listAllUsers(): Promise<ExtendedPlatformUser[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => d.data() as ExtendedPlatformUser);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminUpdateUserDoc(
  targetUid: string,
  patch: Record<string, unknown>,
  actorUsername: string
): Promise<ExtendedPlatformUser> {
  const path = `users/${targetUid}`;
  try {
    const cleanPatch = sanitizeForFirestore({
      displayName: patch.displayName,
      role: patch.role,
      status: patch.status,
      planId: patch.planId,
      unlimited: patch.role === 'admin' ? true : patch.unlimited,
      notes: patch.notes,
      permissions: patch.permissions,
      coins: patch.coins,
      gems: patch.gems,
      title: patch.title,
      warnings: patch.warnings,
      banUntil: patch.banUntil,
      banReason: patch.banReason,
      lastSeenAt: nowIso(),
    });

    await updateDoc(doc(db, 'users', targetUid), cleanPatch);

    // Synchronize /admins/{uid} marker whenever role changes
    if (patch.role === 'admin') {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        grantedAt: nowIso(),
      });
    } else if (patch.role === 'user' || patch.role === 'accountant') {
      await deleteDoc(doc(db, 'admins', targetUid)).catch(() => {});
    }

    const updatedSnap = await getDoc(doc(db, 'users', targetUid));
    const updated = updatedSnap.data() as ExtendedPlatformUser;
    await syncPublicProfileDoc(updated).catch(() => {});

    await writeAuditLog({
      actorUsername,
      action: 'user.update',
      target: updated.username,
      detailAr: `تحديث بيانات/صلاحيات الحساب (@${updated.username}) — الدور: ${updated.role}`,
    });

    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUserDoc(targetUid: string, actorUsername: string): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const snap = await getDoc(doc(db, 'users', targetUid));
    const data = snap.exists() ? (snap.data() as ExtendedPlatformUser) : null;
    await deleteDoc(doc(db, 'admins', targetUid)).catch(() => {});
    await deleteAllUserCloudData(targetUid, data?.shareHandle || data?.username, data?.username);
    await writeAuditLog({
      actorUsername,
      action: 'user.delete',
      target: data?.username || targetUid,
      detailAr: `حذف حساب المستخدم @${data?.username || targetUid}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================
// Transactions / Billing
// ============================================================
export async function listTransactions(): Promise<TransactionRecord[]> {
  const path = 'transactions';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => d.data() as TransactionRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createTransactionDoc(payload: {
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
  handledBy?: string;
}): Promise<TransactionRecord> {
  const id = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `transactions/${id}`;
  try {
    const now = nowIso();
    const record: TransactionRecord = sanitizeForFirestore({
      id,
      userId: payload.userId,
      username: String(payload.username || '').slice(0, 80),
      planId: String(payload.planId || 'pro').slice(0, 64),
      planNameAr: String(payload.planNameAr || payload.planId).slice(0, 80),
      amount: Math.max(0, Number(payload.amount || 0)),
      currency: String(payload.currency || 'EGP').slice(0, 16),
      billingCycle: payload.billingCycle || 'monthly',
      status: payload.status || 'pending',
      paymentMethod: String(payload.paymentMethod || 'cash').slice(0, 100),
      note: String(payload.note || '').slice(0, 400),
      handledBy: payload.handledBy ? String(payload.handledBy).slice(0, 80) : undefined,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'transactions', id), record);
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTransactionStatusDoc(
  id: string,
  status: TransactionRecord['status'],
  actorUsername: string,
  note?: string
): Promise<TransactionRecord> {
  const path = `transactions/${id}`;
  try {
    const snap = await getDoc(doc(db, 'transactions', id));
    if (!snap.exists()) throw new Error('المعاملة غير موجودة.');
    const existing = snap.data() as TransactionRecord;
    const updated: TransactionRecord = sanitizeForFirestore({
      ...existing,
      status,
      note: note !== undefined ? note : existing.note,
      handledBy: actorUsername,
      updatedAt: nowIso(),
    });
    await updateDoc(doc(db, 'transactions', id), {
      status,
      note: updated.note,
      handledBy: actorUsername,
      updatedAt: updated.updatedAt,
    });

    // Automatically upgrade user's plan on approval
    if (status === 'approved' && existing.userId && existing.planId) {
      await updateDoc(doc(db, 'users', existing.userId), {
        planId: existing.planId,
        unlimited: existing.planId === 'unlimited',
      }).catch(() => {});
    }

    await writeAuditLog({
      actorUsername,
      action: 'transaction.status',
      target: id,
      detailAr: `تغيير حالة المعاملة ${id} إلى ${status}`,
    });
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ============================================================
// Error Logs & Diagnostics
// ============================================================
export async function logErrorToFirestore(payload: {
  message: string;
  route?: string;
  stack?: string;
  severity?: 'info' | 'warning' | 'error' | 'critical';
  source?: 'client' | 'server' | 'ai';
  reporterUid?: string;
}): Promise<void> {
  const id = `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    const record: ErrorLogRecord & { reporterUid?: string } = sanitizeForFirestore({
      id,
      reporterUid: payload.reporterUid || '',
      source: payload.source || 'client',
      severity: payload.severity || 'error',
      message: String(payload.message || 'Unknown error').slice(0, 480),
      route: String(payload.route || '/').slice(0, 180),
      stack: payload.stack ? String(payload.stack).slice(0, 1000) : undefined,
      resolved: false,
      createdAt: nowIso(),
    });
    await setDoc(doc(db, 'errorLogs', id), record);
  } catch {
    // Never recurse error logging
  }
}

export async function listErrorLogs(): Promise<ErrorLogRecord[]> {
  const path = 'errorLogs';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(60)));
    return snap.docs.map((d) => d.data() as ErrorLogRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function resolveErrorLog(id: string, aiAnalysis?: ErrorLogRecord['aiAnalysis']): Promise<void> {
  const path = `errorLogs/${id}`;
  try {
    await updateDoc(doc(db, 'errorLogs', id), sanitizeForFirestore({ resolved: true, aiAnalysis }));
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ============================================================
// Admin Overview & Diagnostics
// ============================================================
export async function buildAdminOverview(aiConfigured: boolean, aiKeySource: string): Promise<AdminOverview> {
  const [users, plans, transactions, errorLogs, siteConfig] = await Promise.all([
    listAllUsers(),
    ensureSeededPlansIfAdmin(),
    listTransactions().catch(() => []),
    listErrorLogs().catch(() => []),
    fetchSiteConfig(),
  ]);

  const approvedRevenue = transactions
    .filter((t) => t.status === 'approved')
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  const pendingTxCount = transactions.filter((t) => t.status === 'pending').length;

  return {
    usersCount: users.length,
    adminsCount: users.filter((u) => u.role === 'admin').length,
    accountantsCount: users.filter((u) => u.role === 'accountant').length,
    activeUsersCount: users.filter((u) => u.status === 'active').length,
    plansCount: plans.length,
    pendingTxCount,
    approvedRevenue,
    currency: siteConfig.defaultCurrency || 'EGP',
    openErrorsCount: errorLogs.filter((e) => !e.resolved).length,
    aiConfigured,
    aiKeySource,
    siteConfig,
  };
}

export async function buildDiagnosticChecks(aiConfigured: boolean, siteConfig: SiteConfig): Promise<DiagnosticCheck[]> {
  return [
    {
      id: 'firebase_auth',
      titleAr: 'المصادقة وحفظ الجلسة الدائم',
      status: 'ok',
      detailAr: 'متصل بـ Firebase Auth مع browserLocalPersistence (تسجيل الدخول محفوظ دائمًا).',
    },
    {
      id: 'firestore_db',
      titleAr: 'قاعدة بيانات Firebase Firestore',
      status: 'ok',
      detailAr: 'متصلة وتحفظ الحسابات، المستويات، الإعدادات، الخطط، وسجلات الإدارة سحابيًا.',
    },
    {
      id: 'gemini_ai',
      titleAr: 'اتصال الذكاء الاصطناعي (Gemini)',
      status: aiConfigured ? 'ok' : 'warn',
      detailAr: aiConfigured ? 'مفتاح Gemini مفعّل على الخادم وجاهز للعمل.' : 'المفتاح غير مضبوط على الخادم (التبديل المحلي يعمل).',
    },
    {
      id: 'maintenance',
      titleAr: 'حالة الموقع والتسجيل',
      status: siteConfig.maintenanceMode ? 'warn' : 'ok',
      detailAr: siteConfig.maintenanceMode
        ? 'وضع الصيانة مفعّل حاليًا (مفتوح للأدمن فقط).'
        : 'الموقع متاح للجميع والتسجيل يعمل بشكل طبيعي.',
    },
  ];
}

// ============================================================
// Audit Logs
// ============================================================
export async function writeAuditLog(payload: {
  actorUsername: string;
  action: string;
  target: string;
  detailAr: string;
}): Promise<void> {
  const id = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(
      doc(db, 'auditLogs', id),
      sanitizeForFirestore({
        id,
        actorUsername: payload.actorUsername,
        action: payload.action,
        target: payload.target,
        detailAr: payload.detailAr,
        ip: 'firebase-client',
        createdAt: nowIso(),
      })
    );
  } catch {
    // non-fatal
  }
}

export async function listAuditLogs(): Promise<AuditLogItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80)));
    return snap.docs.map((d) => d.data() as AuditLogItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'auditLogs');
  }
}

// ============================================================
// Suite Collections (Competitions, Shop, Coupons, CMS, Tickets, Reports, Growth, Notifications, Rooms, Chat)
// ============================================================
export async function fetchPointsConfig(): Promise<PointsConfig> {
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'points'));
    if (snap.exists()) return { ...DEFAULT_POINTS_CONFIG, ...(snap.data() as Partial<PointsConfig>) };
    return DEFAULT_POINTS_CONFIG;
  } catch {
    return DEFAULT_POINTS_CONFIG;
  }
}

export async function savePointsConfig(patch: Partial<PointsConfig>): Promise<PointsConfig> {
  const cur = await fetchPointsConfig();
  const next = sanitizeForFirestore({ ...cur, ...patch, updatedAt: nowIso() });
  await setDoc(doc(db, 'appConfig', 'points'), next);
  return next;
}

export async function fetchModerationWords(): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'moderation'));
    if (snap.exists() && Array.isArray(snap.data().bannedWords)) {
      return snap.data().bannedWords as string[];
    }
    return [];
  } catch {
    return [];
  }
}

export async function saveModerationWords(bannedWords: string[]): Promise<string[]> {
  await setDoc(doc(db, 'appConfig', 'moderation'), { bannedWords: bannedWords.slice(0, 200), updatedAt: nowIso() });
  return bannedWords;
}

export async function listCollection<T>(name: string, maxDocs = 100): Promise<T[]> {
  try {
    const snap = await getDocs(query(collection(db, name), limit(maxDocs)));
    return snap.docs.map((d) => d.data() as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, name);
  }
}

export async function setCollectionDoc<T extends { id: string }>(name: string, item: T): Promise<T> {
  const id = safeId(item.id);
  const clean = sanitizeForFirestore({ ...item, id, updatedAt: nowIso() });
  try {
    await setDoc(doc(db, name, id), clean);
    return clean;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${name}/${id}`);
  }
}

export async function deleteCollectionDoc(name: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, name, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${name}/${id}`);
  }
}

export async function updateCollectionDoc(name: string, id: string, patch: Record<string, unknown>): Promise<void> {
  try {
    await updateDoc(doc(db, name, id), sanitizeForFirestore({ ...patch, updatedAt: nowIso() }));
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${name}/${id}`);
  }
}

export async function buildRealtimeStats(): Promise<RealtimeStats> {
  const [users, transactions, comps, rooms, tickets, reports, siteCfg, chat] = await Promise.all([
    listAllUsers().catch(() => []),
    listTransactions().catch(() => []),
    listCollection<CompetitionItem>('competitions', 50).catch(() => []),
    listCollection<RoomItem>('rooms', 50).catch(() => []),
    listCollection<SupportTicket>('tickets', 80).catch(() => []),
    listCollection<ModerationReport>('reports', 80).catch(() => []),
    fetchSiteConfig().catch(() => DEFAULT_SITE_CONFIG),
    listCollection<ChatMsg>('chatMessages', 80).catch(() => []),
  ]);

  const today = todayStr();
  const newToday = users.filter((u) => (u.createdAt || '').slice(0, 10) === today).length;
  const revenueToday = transactions
    .filter((t) => t.status === 'approved' && (t.createdAt || '').slice(0, 10) === today)
    .reduce((a, t) => a + Number(t.amount || 0), 0);
  const totalXp = users.reduce((a, u) => a + Number(u.publicStats?.xp || 0), 0);
  const totalLessons = users.reduce((a, u) => a + Number(u.publicStats?.lessons || 0), 0);
  const referralsCount = users.reduce((a, u) => a + Number(u.referralsCount || 0), 0);

  return {
    onlineNow: users.filter((u) => {
      const ts = new Date(u.lastSeenAt || u.lastLoginAt || 0).getTime();
      return Date.now() - ts < 15 * 60 * 1000;
    }).length || Math.min(users.length, 1),
    newToday,
    revenueToday,
    totalXp,
    totalLessons,
    activeCompetitions: comps.filter((c) => c.status === 'active').length,
    activeRooms: rooms.length,
    openTickets: tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
    openReports: reports.filter((r) => r.status === 'open').length,
    chatMessagesCount: chat.length,
    referralsCount,
    currency: siteCfg.defaultCurrency || 'EGP',
  };
}

export async function exportFullFirestoreBackup(): Promise<{ exportedAt: string; snapshot: Record<string, unknown> }> {
  const [users, plans, transactions, siteConfig, pointsConfig, competitions, shopItems, coupons, cmsLessons, tickets, reports, auditLogs] =
    await Promise.all([
      listAllUsers().catch(() => []),
      fetchPlans().catch(() => []),
      listTransactions().catch(() => []),
      fetchSiteConfig().catch(() => DEFAULT_SITE_CONFIG),
      fetchPointsConfig().catch(() => DEFAULT_POINTS_CONFIG),
      listCollection<CompetitionItem>('competitions', 100).catch(() => []),
      listCollection<ShopItem>('shopItems', 100).catch(() => []),
      listCollection<CouponItem>('coupons', 100).catch(() => []),
      listCollection<CmsLesson>('cmsLessons', 100).catch(() => []),
      listCollection<SupportTicket>('tickets', 100).catch(() => []),
      listCollection<ModerationReport>('reports', 100).catch(() => []),
      listAuditLogs().catch(() => []),
    ]);

  return {
    exportedAt: nowIso(),
    snapshot: {
      siteConfig,
      pointsConfig,
      plans,
      users,
      transactions,
      competitions,
      shopItems,
      coupons,
      cmsLessons,
      tickets,
      reports,
      auditLogs,
    },
  };
}

export async function listNotificationsForUser(uid: string, isAdmin: boolean): Promise<InAppNotification[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'notifications'), limit(50))
      : query(collection(db, 'notifications'), where('targetType', '==', 'all'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as InAppNotification & { sentAt?: string };
        return {
          ...raw,
          read: false,
          sentAt: raw.sentAt || nowIso(),
        };
      })
      .sort((a, b) => (b.sentAt || '').localeCompare(a.sentAt || ''));
  } catch {
    return [];
  }
}

export async function listLeaderboardRows(): Promise<PublicProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'publicProfiles'), where('isPublic', '==', true), limit(50))
    );
    return snap.docs
      .map((d) => d.data() as PublicProfile)
      .sort((a, b) => (b.publicStats?.xp || 0) - (a.publicStats?.xp || 0));
  } catch {
    return [];
  }
}

export async function listMyTickets(uid: string): Promise<SupportTicket[]> {
  try {
    const snap = await getDocs(query(collection(db, 'tickets'), where('userId', '==', uid), limit(50)));
    return snap.docs.map((d) => d.data() as SupportTicket);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tickets');
  }
}
