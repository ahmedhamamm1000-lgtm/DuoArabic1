import { create } from 'zustand';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  auth,
  authPersistenceReady,
  googleProvider,
  normalizeUsername,
  usernameToAuthEmail,
} from '@/src/lib/firebase/index';
import {
  claimUsernameMapping,
  DEFAULT_PLANS,
  DEFAULT_SITE_CONFIG,
  ensureFirebaseUserAccount,
  fetchPlans,
  fetchSiteConfig,
  lookupUsernameAuthEmail,
  lookupUsernameRecord,
  type ExtendedPlatformUser,
} from '@/src/lib/firebase/cloudData';
import { forceSyncAllNow, startCloudSync, stopCloudSync } from '@/src/lib/firebase/sync';
import {
  platformApi,
  registerCurrentUserGetter,
  setAuthToken,
  type PlanRecord,
  type PlatformUser,
  type SiteConfig,
} from '@/src/lib/api/platform';

function mapFirebaseAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('اسم المستخدم أو البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    case 'auth/email-already-in-use':
      return new Error('اسم المستخدم أو البريد الإلكتروني مستخدم بالفعل.');
    case 'auth/weak-password':
      return new Error('كلمة المرور ضعيفة، يجب أن تكون 6 أحرف على الأقل.');
    case 'auth/invalid-email':
      return new Error('صيغة البريد الإلكتروني أو اسم المستخدم غير صالحة.');
    case 'auth/too-many-requests':
      return new Error('محاولات كثيرة متتالية. انتظر قليلًا ثم حاول مرة أخرى.');
    case 'auth/popup-closed-by-user':
      return new Error('تم إغلاق نافذة Google قبل إتمام العملية.');
    case 'auth/popup-blocked':
      return new Error('المتصفح منع النافذة المنبثقة. اسمح بالنوافذ المنبثقة وحاول مجددًا.');
    case 'auth/unauthorized-domain':
      return new Error('هذا النطاق غير مضاف في Authorized Domains داخل إعدادات Firebase Authentication.');
    case 'auth/credential-already-in-use':
      return new Error('حساب Google هذا مرتبط بحساب آخر بالفعل.');
    case 'auth/provider-already-linked':
      return new Error('هذه الطريقة مرتبطة بحسابك بالفعل.');
    case 'auth/operation-not-allowed':
      return new Error(
        'تسجيل الدخول باسم المستخدم وكلمة المرور يحتاج تفعيل Email/Password من Firebase Console → Authentication → Sign-in method.'
      );
    case 'auth/requires-recent-login':
      return new Error('لأسباب أمنية، سجّل خروجك وأعد الدخول ثم حاول الربط مجددًا.');
    default:
      return err instanceof Error ? err : new Error('تعذر إتمام العملية حاليًا.');
  }
}

interface AuthState {
  initialized: boolean;
  loading: boolean;
  user: PlatformUser | null;
  linkedProviders: string[];
  hasAdmin: boolean;
  siteConfig: SiteConfig | null;
  plans: PlanRecord[];
  initialize: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  loginWithGoogle: () => Promise<{ user: PlatformUser; isNewUser: boolean }>;
  loginWithCredentials: (identifier: string, password: string) => Promise<PlatformUser>;
  registerWithCredentials: (
    username: string,
    password: string,
    displayName?: string
  ) => Promise<{ user: PlatformUser; isNewUser: boolean }>;
  linkGoogleAccount: () => Promise<void>;
  linkPasswordAccount: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (password?: string, confirmUsername?: string) => Promise<void>;
  setUser: (user: PlatformUser | null) => void;
  setSiteConfig: (cfg: SiteConfig) => void;
  setPlans: (plans: PlanRecord[]) => void;
}

let authListenerStarted = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  initialized: false,
  loading: false,
  user: null,
  linkedProviders: [],
  hasAdmin: true,
  siteConfig: DEFAULT_SITE_CONFIG,
  plans: DEFAULT_PLANS,

  initialize: async () => {
    registerCurrentUserGetter(() => get().user as ExtendedPlatformUser | null);
    if (authListenerStarted) return;
    authListenerStarted = true;
    set({ loading: true });

    await authPersistenceReady;

    void Promise.all([
      fetchSiteConfig().catch(() => DEFAULT_SITE_CONFIG),
      fetchPlans().catch(() => DEFAULT_PLANS),
    ]).then(([siteConfig, plans]) => {
      set({ siteConfig, plans: plans.filter((p) => p.active) });
    });

    onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        stopCloudSync();
        setAuthToken('');
        set({ user: null, linkedProviders: [], initialized: true, loading: false });
        return;
      }

      try {
        const idToken = await fbUser.getIdToken();
        setAuthToken(idToken);
        const linkedProviders = fbUser.providerData.map((p) => p.providerId);
        const { user } = await ensureFirebaseUserAccount(fbUser);
        set({ user, linkedProviders, initialized: true, loading: false });
        await startCloudSync(user);
      } catch (err) {
        console.error('Failed to hydrate Firebase user session:', err);
        set({ initialized: true, loading: false });
      }
    });
  },

  refreshConfig: async () => {
    try {
      const [siteConfig, plans] = await Promise.all([fetchSiteConfig(), fetchPlans()]);
      set({ siteConfig, plans: plans.filter((p) => p.active) });
    } catch {
      // keep existing config
    }
  },

  loginWithGoogle: async () => {
    set({ loading: true });
    try {
      await authPersistenceReady;
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      setAuthToken(idToken);
      const linkedProviders = cred.user.providerData.map((p) => p.providerId);
      const { user, isNewUser } = await ensureFirebaseUserAccount(cred.user);
      set({ user, linkedProviders, hasAdmin: true, initialized: true, loading: false });
      await startCloudSync(user);
      return { user, isNewUser };
    } catch (err) {
      set({ loading: false });
      throw mapFirebaseAuthError(err);
    }
  },

  loginWithCredentials: async (identifier, password) => {
    set({ loading: true });
    try {
      await authPersistenceReady;
      const raw = identifier.trim().toLowerCase();
      let emailToUse = raw;
      if (!raw.includes('@')) {
        const cleanUser = normalizeUsername(raw);
        if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
          throw new Error('أدخل اسم مستخدم صالح (3–32 حرفًا إنجليزيًا) أو بريد Google الإلكتروني.');
        }
        const mapped = await lookupUsernameAuthEmail(cleanUser);
        emailToUse = mapped || usernameToAuthEmail(cleanUser);
      }

      const cred = await signInWithEmailAndPassword(auth, emailToUse, password);
      const idToken = await cred.user.getIdToken();
      setAuthToken(idToken);
      const linkedProviders = cred.user.providerData.map((p) => p.providerId);
      const { user } = await ensureFirebaseUserAccount(cred.user);
      set({ user, linkedProviders, initialized: true, loading: false });
      await startCloudSync(user);
      return user;
    } catch (err) {
      set({ loading: false });
      throw mapFirebaseAuthError(err);
    }
  },

  registerWithCredentials: async (username, password, displayName) => {
    set({ loading: true });
    try {
      await authPersistenceReady;
      const cleanUser = normalizeUsername(username);
      if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
        throw new Error('اسم المستخدم يجب أن يكون 3 إلى 32 حرفًا إنجليزيًا أو أرقامًا بدون مسافات.');
      }
      if (password.length < 6) {
        throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      }

      const synthEmail = usernameToAuthEmail(cleanUser);
      const existingRec = await lookupUsernameRecord(cleanUser);
      if (existingRec && !existingRec.authEmail.toLowerCase().endsWith('@duoarabic.app')) {
        throw new Error(`اسم المستخدم (@${cleanUser}) مرتبط بحساب Google آخر.`);
      }

      const cred = await createUserWithEmailAndPassword(auth, synthEmail, password);
      const finalDisplay = (displayName || cleanUser).trim().slice(0, 80);
      await updateProfile(cred.user, { displayName: finalDisplay }).catch(() => {});

      const idToken = await cred.user.getIdToken();
      setAuthToken(idToken);
      const linkedProviders = cred.user.providerData.map((p) => p.providerId);
      const { user, isNewUser } = await ensureFirebaseUserAccount(cred.user, {
        username: cleanUser,
        displayName: finalDisplay,
      });
      await claimUsernameMapping(cred.user.uid, cleanUser, synthEmail).catch(() => {});
      set({ user, linkedProviders, initialized: true, loading: false });
      await startCloudSync(user);
      return { user, isNewUser };
    } catch (err) {
      set({ loading: false });
      throw mapFirebaseAuthError(err);
    }
  },

  linkGoogleAccount: async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('يرجى تسجيل الدخول أولًا.');
    try {
      const cred = await linkWithPopup(fbUser, googleProvider);
      await cred.user.reload();
      const linkedProviders = cred.user.providerData.map((p) => p.providerId);
      const { user } = await ensureFirebaseUserAccount(cred.user);
      set({ user, linkedProviders });
      // Keep username mapping pointed at the password provider email so username + password sign-in stays working
      const passwordEmail = cred.user.providerData.find((p) => p.providerId === 'password')?.email;
      const googleEmail = cred.user.providerData.find((p) => p.providerId === 'google.com')?.email;
      const mappingEmail = passwordEmail || cred.user.email || googleEmail;
      if (user.username && mappingEmail) {
        await claimUsernameMapping(cred.user.uid, user.username, mappingEmail).catch(() => {});
      }
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  linkPasswordAccount: async (username, password) => {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('يرجى تسجيل الدخول أولًا.');
    const cleanUser = normalizeUsername(username);
    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
      throw new Error('اسم المستخدم يجب أن يكون 3–32 حرفًا إنجليزيًا أو أرقامًا بدون مسافات.');
    }
    if (password.length < 6) {
      throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
    }
    const targetEmail = fbUser.email || usernameToAuthEmail(cleanUser);
    const existingRec = await lookupUsernameRecord(cleanUser);
    if (
      existingRec &&
      existingRec.uid &&
      existingRec.uid !== fbUser.uid &&
      !existingRec.authEmail.toLowerCase().endsWith('@duoarabic.app')
    ) {
      throw new Error(`اسم المستخدم (@${cleanUser}) مرتبط بحساب آخر بالفعل، اختر اسمًا آخر.`);
    }
    try {
      const credential = EmailAuthProvider.credential(targetEmail, password);
      const res = await linkWithCredential(fbUser, credential);
      const linkedProviders = res.user.providerData.map((p) => p.providerId);
      const passwordEmail = res.user.providerData.find((p) => p.providerId === 'password')?.email || targetEmail;
      await claimUsernameMapping(res.user.uid, cleanUser, passwordEmail);
      const cur = get().user;
      if (cur) {
        const updated = await platformApi.updateProfile({ shareHandle: cur.shareHandle || cleanUser });
        set({ user: { ...updated.user, username: cleanUser }, linkedProviders });
      } else {
        set({ linkedProviders });
      }
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  },

  logout: async () => {
    await forceSyncAllNow().catch(() => {});
    stopCloudSync();
    await signOut(auth);
    setAuthToken('');
    set({ user: null, linkedProviders: [] });
  },

  deleteAccount: async (password, confirmUsername) => {
    stopCloudSync();
    await platformApi.deleteAccount({ password, confirmUsername });
    setAuthToken('');
    set({ user: null, linkedProviders: [] });
  },

  setUser: (user) => set({ user }),
  setSiteConfig: (siteConfig) => set({ siteConfig }),
  setPlans: (plans) => set({ plans }),
}));
