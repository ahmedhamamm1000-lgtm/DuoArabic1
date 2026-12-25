import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, EyeOff, Loader2, Lock, Mail, Moon, Sun, User } from 'lucide-react';
import { DuoMascot } from '@/src/components/mascot/DuoMascot';
import { useAuthStore } from '@/src/stores/authStore';
import { useLabStore } from '@/src/stores/labStore';

interface AuthScreenProps {
  onToast: (msg: string, kind?: 'success' | 'error' | 'info') => void;
}

const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'h-5 w-5' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.11A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.6H1.26a12 12 0 0 0 0 10.8l4.01-3.11z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.6l4.01 3.11C6.22 6.86 8.87 4.75 12 4.75z"
    />
  </svg>
);

export const AuthScreen: React.FC<AuthScreenProps> = ({ onToast }) => {
  const { siteConfig, loginWithGoogle, loginWithCredentials, registerWithCredentials } = useAuthStore();
  const { theme, toggleTheme } = useLabStore();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState<'form' | 'google' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const brandName = siteConfig?.siteName || 'دو-عربي';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanId = identifier.trim();
    if (!cleanId) {
      setErrorMsg(mode === 'login' ? 'أدخل اسم المستخدم أو البريد الإلكتروني.' : 'أدخل اسم المستخدم.');
      return;
    }
    if (mode === 'register' && !/^[a-zA-Z0-9._-]{3,32}$/.test(cleanId)) {
      setErrorMsg('اسم المستخدم يجب أن يتكون من 3 إلى 32 حرفًا إنجليزيًا أو أرقامًا بدون مسافات.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setErrorMsg('كلمتا المرور غير متطابقتين.');
      return;
    }

    setBusy('form');
    try {
      if (mode === 'login') {
        const u = await loginWithCredentials(cleanId, password);
        onToast(`أهلًا بعودتك، ${u.displayName}!`, 'success');
      } else {
        const { user } = await registerWithCredentials(cleanId, password, displayName.trim() || cleanId);
        onToast(`مرحبًا بك، ${user.displayName}! تم إنشاء حسابك بنجاح.`, 'success');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إتمام العملية.');
    } finally {
      setBusy(null);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg('');
    setBusy('google');
    try {
      const res = await loginWithGoogle();
      onToast(
        res.isNewUser
          ? `مرحبًا بك، ${res.user.displayName}! تم إنشاء حسابك بنجاح.`
          : `أهلًا بعودتك، ${res.user.displayName}!`,
        'success'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-[#111827] dark:bg-[#0D161B] dark:text-white flex items-center justify-center p-4 sm:p-6 lg:p-10">
      {/* Subtle Ambient Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-[#58CC02]/10 blur-3xl dark:bg-[#58CC02]/8" />
        <div className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-[#1CB0F6]/10 blur-3xl dark:bg-[#1CB0F6]/8" />
      </div>

      {/* Theme Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الداكن'}
        className="fixed top-4 left-4 z-20 flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] shadow-sm transition hover:bg-[#F3F4F6] dark:border-[#2A3A44] dark:bg-[#162229] dark:text-[#FBBF24] dark:hover:bg-[#1E2E37] cursor-pointer"
      >
        {theme === 'dark' ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
      </button>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className="relative z-10 grid w-full max-w-[960px] overflow-hidden rounded-[28px] border border-[#E5E7EB] bg-white shadow-[0_24px_70px_-20px_rgba(15,23,42,0.14)] lg:grid-cols-12 dark:border-[#24343D] dark:bg-[#131F26] dark:shadow-[0_24px_70px_-20px_rgba(0,0,0,0.55)]"
      >
        {/* Brand Panel (Desktop Right in RTL) */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#58CC02] via-[#46B800] to-[#1CB0F6] p-10 text-white lg:col-span-5 lg:flex">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.22),transparent_55%)]" />
          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm">
              <DuoMascot mood="happy" size={40} />
            </div>
            <span className="text-2xl font-black tracking-tight">{brandName}</span>
          </div>

          <div className="relative my-auto space-y-4">
            <h1 className="text-3xl font-black leading-snug">
              تعلّم الإنجليزية بأسلوب ممتع ومتدرج.
            </h1>
            <p className="text-sm font-bold leading-relaxed text-white/90">
              مسارات تفاعلية، محادثات ذكية، تمارين نطق وتحديات يومية مصممة خصيصًا للناطقين بالعربية.
            </p>
          </div>

          <div className="relative flex items-center justify-between text-xs font-bold text-white/80">
            <span className="font-en" dir="ltr">duoarabic.vercel.app</span>
            <span>© {new Date().getFullYear()} {brandName}</span>
          </div>
        </div>

        {/* Auth Form Panel */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
          {/* Mobile Brand Header */}
          <div className="mb-6 flex items-center justify-center gap-2.5 lg:hidden">
            <DuoMascot mood="happy" size={42} />
            <span className="text-2xl font-black text-[#58CC02]">{brandName}</span>
          </div>

          <div className="mx-auto w-full max-w-[400px] space-y-6">
            {/* Heading */}
            <div className="space-y-1.5 text-center lg:text-right">
              <h2 className="text-2xl font-black tracking-tight text-[#111827] dark:text-white">
                {mode === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب جديد'}
              </h2>
              <p className="text-sm font-semibold text-[#6B7280] dark:text-[#9CB0BA]">
                {mode === 'login'
                  ? 'أدخل اسم المستخدم أو بريد Google وكلمة المرور للمتابعة'
                  : 'أنشئ حسابك في ثوانٍ وابدأ رحلة التعلّم فورًا'}
              </p>
            </div>

            {/* Segmented Switch */}
            <div className="grid grid-cols-2 rounded-2xl bg-[#F3F4F6] p-1 dark:bg-[#0D161B]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg('');
                }}
                className={`rounded-xl py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#111827] shadow-sm dark:bg-[#1A2B32] dark:text-white'
                    : 'text-[#6B7280] hover:text-[#111827] dark:text-[#8CA0AB] dark:hover:text-white'
                }`}
              >
                تسجيل الدخول
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg('');
                }}
                className={`rounded-xl py-2.5 text-sm font-extrabold transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#111827] shadow-sm dark:bg-[#1A2B32] dark:text-white'
                    : 'text-[#6B7280] hover:text-[#111827] dark:text-[#8CA0AB] dark:hover:text-white'
                }`}
              >
                إنشاء حساب
              </button>
            </div>

            {/* Google Sign-In Button */}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleGoogle()}
              className="flex w-full items-center justify-center gap-3 rounded-2xl border border-[#D1D5DB] bg-white px-4 py-3 text-sm font-extrabold text-[#111827] shadow-xs transition hover:bg-[#F9FAFB] active:scale-[0.99] disabled:opacity-60 dark:border-[#2C3E47] dark:bg-[#1A2B32] dark:text-white dark:hover:bg-[#22353E] cursor-pointer"
            >
              {busy === 'google' ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#4285F4]" />
              ) : (
                <GoogleIcon className="h-5 w-5 shrink-0" />
              )}
              <span>المتابعة باستخدام Google</span>
            </button>

            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-[#E5E7EB] dark:bg-[#24343D]" />
              <span className="text-xs font-bold text-[#9CA3AF] dark:text-[#7D929D]">أو</span>
              <div className="h-px flex-1 bg-[#E5E7EB] dark:bg-[#24343D]" />
            </div>

            {/* Credentials Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-extrabold text-[#374151] dark:text-[#DCE6EC]">
                  {mode === 'login' ? 'اسم المستخدم أو بريد Google' : 'اسم المستخدم (بالإنجليزية)'}
                </span>
                <div className="relative">
                  {mode === 'login' ? (
                    <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                  ) : (
                    <User className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                  )}
                  <input
                    dir="ltr"
                    type="text"
                    autoComplete={mode === 'login' ? 'username' : 'username'}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={mode === 'login' ? 'username or email@gmail.com' : 'ahmed_1'}
                    required
                    className="font-en w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] py-3 pr-10 pl-3.5 text-sm font-semibold text-[#111827] outline-none transition focus:border-[#58CC02] focus:bg-white focus:ring-4 focus:ring-[#58CC02]/15 dark:border-[#2C3E47] dark:bg-[#0D161B] dark:text-white dark:focus:border-[#58CC02] dark:focus:bg-[#131F26]"
                  />
                </div>
              </label>

              <AnimatePresence initial={false}>
                {mode === 'register' && (
                  <motion.label
                    key="displayName"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="block space-y-1.5 overflow-hidden"
                  >
                    <span className="text-xs font-extrabold text-[#374151] dark:text-[#DCE6EC]">
                      الاسم الكامل (اختياري)
                    </span>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="مثال: أحمد محمد"
                      className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 py-3 text-sm font-semibold text-[#111827] outline-none transition focus:border-[#58CC02] focus:bg-white focus:ring-4 focus:ring-[#58CC02]/15 dark:border-[#2C3E47] dark:bg-[#0D161B] dark:text-white dark:focus:border-[#58CC02] dark:focus:bg-[#131F26]"
                    />
                  </motion.label>
                )}
              </AnimatePresence>

              <label className="block space-y-1.5">
                <span className="text-xs font-extrabold text-[#374151] dark:text-[#DCE6EC]">
                  كلمة المرور
                </span>
                <div className="relative">
                  <Lock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    dir="ltr"
                    type={showPass ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="font-en w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] py-3 pr-10 pl-10 text-sm font-semibold text-[#111827] outline-none transition focus:border-[#58CC02] focus:bg-white focus:ring-4 focus:ring-[#58CC02]/15 dark:border-[#2C3E47] dark:bg-[#0D161B] dark:text-white dark:focus:border-[#58CC02] dark:focus:bg-[#131F26]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="إظهار أو إخفاء كلمة المرور"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#374151] dark:hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <AnimatePresence initial={false}>
                {mode === 'register' && (
                  <motion.label
                    key="confirmPassword"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="block space-y-1.5 overflow-hidden"
                  >
                    <span className="text-xs font-extrabold text-[#374151] dark:text-[#DCE6EC]">
                      تأكيد كلمة المرور
                    </span>
                    <input
                      dir="ltr"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      minLength={6}
                      className="font-en w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 py-3 text-sm font-semibold text-[#111827] outline-none transition focus:border-[#58CC02] focus:bg-white focus:ring-4 focus:ring-[#58CC02]/15 dark:border-[#2C3E47] dark:bg-[#0D161B] dark:text-white dark:focus:border-[#58CC02] dark:focus:bg-[#131F26]"
                    />
                  </motion.label>
                )}
              </AnimatePresence>

              {errorMsg && (
                <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-bold leading-relaxed text-[#B91C1C] dark:border-[#7F1D1D] dark:bg-[#3A171A] dark:text-[#FCA5A5]">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={busy !== null}
                className="btn-3d flex w-full items-center justify-center gap-2 rounded-2xl border-b-[#46A302] bg-[#58CC02] px-4 py-3.5 text-sm font-black text-white hover:bg-[#61DA06] disabled:opacity-60"
              >
                {busy === 'form' ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : mode === 'login' ? (
                  'تسجيل الدخول'
                ) : (
                  'إنشاء الحساب'
                )}
              </button>
            </form>

            {/* Footer toggle */}
            <p className="text-center text-xs font-bold text-[#6B7280] dark:text-[#9CB0BA]">
              {mode === 'login' ? 'ليس لديك حساب؟ ' : 'لديك حساب بالفعل؟ '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setErrorMsg('');
                }}
                className="font-black text-[#1CB0F6] hover:underline cursor-pointer"
              >
                {mode === 'login' ? 'أنشئ حسابًا الآن' : 'سجّل دخولك'}
              </button>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
