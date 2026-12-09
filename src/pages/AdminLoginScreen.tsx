import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { Eye, EyeOff, KeyRound, Lock, LogIn, LogOut, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { auth, googleProvider } from '../lib/firebase';
import { STORE_NAME_URDU, STORE_SUBTITLE_URDU } from '../utils/formatters';

interface AdminLoginScreenProps {
  currentUser: User | null;
  unauthorizedEmail: string | null;
  onRefreshAuth: () => Promise<void>;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `گوگل لاگ ان کے لیے موجودہ ویب سائٹ (${host}) Firebase Console میں Authorized Domains میں شامل نہیں ہے۔ اوپر ای میل اور پاس ورڈ سے لاگ ان کریں یا Firebase Console میں ${host} شامل کریں۔`;
    case 'auth/operation-not-allowed':
      return 'ای میل اور پاس ورڈ لاگ ان ابھی Firebase Console میں آن نہیں ہے۔ براہِ کرم Firebase Console → Authentication → Sign-in method میں جا کر Email/Password کو Enable کریں۔';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ای میل آئی ڈی یا پاس ورڈ غلط ہے۔ براہِ کرم چیک کر کے دوبارہ درج کریں۔';
    case 'auth/invalid-email':
      return 'براہِ کرم درست ای میل آئی ڈی درج کریں۔';
    case 'auth/email-already-in-use':
      return 'اس ای میل پر اکاؤنٹ پہلے سے موجود ہے۔ براہِ کرم "لاگ ان" موڈ میں پاس ورڈ درج کریں۔';
    case 'auth/weak-password':
      return 'پاس ورڈ کم از کم 6 حروف یا ہندسوں کا ہونا چاہیے۔';
    case 'auth/popup-closed-by-user':
      return 'گوگل لاگ ان ونڈو بند کر دی گئی۔ براہِ کرم دوبارہ کوشش کریں۔';
    case 'auth/popup-blocked':
      return 'براؤزر نے لاگ ان پاپ اپ بلاک کر دیا ہے۔ پاپ اپ کی اجازت دیں یا ای میل اور پاس ورڈ سے لاگ ان کریں۔';
    case 'auth/too-many-requests':
      return 'کئی بار کوشش کی گئی ہے، براہِ کرم چند منٹ بعد دوبارہ کوشش کریں۔';
    default:
      return code
        ? `لاگ ان میں دشواری پیش آئی (${code})۔ براہِ کرم دوبارہ کوشش کریں۔`
        : 'لاگ ان میں دشواری پیش آئی۔ براہِ کرم دوبارہ کوشش کریں۔';
  }
}

export function AdminLoginScreen({
  currentUser,
  unauthorizedEmail,
  onRefreshAuth,
}: AdminLoginScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const needsEmailVerification = Boolean(currentUser && !currentUser.emailVerified);

  const handleEmailPasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setAuthError('');
    setInfoMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setAuthError('براہِ کرم ایڈمن ای میل آئی ڈی اور پاس ورڈ دونوں درج کریں۔');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        if (!cred.user.emailVerified) {
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // ignore rate limit on auto send
          }
        }
      } else {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await sendEmailVerification(cred.user);
        setInfoMsg('اکاؤنٹ بن گیا ہے اور آپ کی ای میل پر تصدیقی لنک بھیج دیا گیا ہے۔');
      }
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setAuthError('');
    setInfoMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setAuthError('پاس ورڈ ری سیٹ کرنے کے لیے پہلے اوپر اپنی ای میل آئی ڈی لکھیں۔');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg('پاس ورڈ تبدیل کرنے کا لنک آپ کی ای میل پر بھیج دیا گیا ہے۔');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (loading) return;
    setLoading(true);
    setAuthError('');
    setInfoMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!currentUser || loading) return;
    setLoading(true);
    setAuthError('');
    setInfoMsg('');
    try {
      await sendEmailVerification(currentUser);
      setInfoMsg('تصدیقی ای میل دوبارہ بھیج دی گئی ہے۔ براہِ کرم ان باکس اور اسپیم فولڈر چیک کریں۔');
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    if (loading) return;
    setLoading(true);
    setAuthError('');
    try {
      await onRefreshAuth();
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    setInfoMsg('');
    await signOut(auth);
  };

  return (
    <div className="min-h-screen bg-[#F6FAF6] flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-md bg-white border border-[#D5E6D8] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-1.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ECF5EE] border border-[#C6E0CC] flex items-center justify-center text-[#15803D]">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="font-display-urdu text-2xl font-bold text-[#0F291A]">
            {STORE_NAME_URDU} — ایڈمن پینل
          </h1>
          <p className="text-sm text-[#4A6B55]">
            {STORE_SUBTITLE_URDU} کے آرڈرز، اسٹاک، سیل، خرید، اُدھار کھاتہ اور منافع دیکھنے کے لیے لاگ ان کریں۔
          </p>
        </div>

        {needsEmailVerification && currentUser ? (
          <div className="bg-[#ECF5EE] border border-[#86EFAC] rounded-xl p-4 space-y-3 text-sm text-[#112418]">
            <div className="flex items-start gap-2.5">
              <MailCheck className="w-5 h-5 text-[#15803D] shrink-0 mt-1" />
              <div>
                <div className="font-bold">ای میل کی تصدیق درکار ہے</div>
                <div className="text-xs font-tabular text-[#3D5A47] mt-0.5">{currentUser.email}</div>
                <p className="text-xs text-[#3D5A47] mt-1">
                  اپنے ای میل ان باکس میں موصول ہونے والے تصدیقی لنک پر کلک کریں، پھر نیچے بٹن دبائیں۔
                </p>
              </div>
            </div>

            {authError && (
              <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-3 py-2 text-xs">
                {authError}
              </div>
            )}
            {infoMsg && (
              <div className="bg-white border border-[#86EFAC] text-[#15803D] rounded-xl px-3 py-2 text-xs">
                {infoMsg}
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleCheckVerification}
                className="w-full min-h-[46px] bg-[#15803D] text-white text-xs font-bold rounded-xl hover:bg-[#166534] flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                <span>تصدیق مکمل ہو گئی — ایڈمن پینل کھولیں</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResendVerification}
                  className="min-h-[42px] bg-white border border-[#C6E0CC] text-[#15803D] text-xs font-bold rounded-xl hover:bg-[#F6FAF6]"
                >
                  دوبارہ لنک بھیجیں
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[42px] bg-white border border-[#D5E6D8] text-[#3D5A47] text-xs font-bold rounded-xl hover:bg-neutral-50"
                >
                  واپس لاگ ان
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {unauthorizedEmail && currentUser ? (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 text-sm text-amber-950">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">یہ آئی ڈی ایڈمن کے طور پر مجاز نہیں ہے</div>
                    <div className="text-xs mt-1 font-tabular text-amber-900">{unauthorizedEmail}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full min-h-[44px] bg-white border border-amber-300 text-amber-900 text-xs font-bold rounded-xl hover:bg-amber-100 transition-colors flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>سائن آؤٹ کر کے دوسری آئی ڈی درج کریں</span>
                </button>
              </div>
            ) : null}

            {/* Login / First-time Password Setup Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#ECF5EE] border border-[#D5E6D8] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setAuthError('');
                  setInfoMsg('');
                }}
                className={`min-h-[40px] text-xs font-bold rounded-lg transition-colors ${
                  mode === 'login' ? 'bg-white text-[#15803D]' : 'text-[#3D5A47]'
                }`}
              >
                آئی ڈی اور پاس ورڈ لاگ ان
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setAuthError('');
                  setInfoMsg('');
                }}
                className={`min-h-[40px] text-xs font-bold rounded-lg transition-colors ${
                  mode === 'register' ? 'bg-white text-[#15803D]' : 'text-[#3D5A47]'
                }`}
              >
                پاس ورڈ سیٹ کریں (پہلی بار)
              </button>
            </div>

            <form onSubmit={handleEmailPasswordSubmit} className="space-y-3.5" noValidate>
              <div className="space-y-1">
                <label htmlFor="admin-email" className="block text-xs font-bold text-[#112418]">
                  ایڈمن آئی ڈی (ای میل)
                </label>
                <input
                  id="admin-email"
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="wakeelahmedsaeed@gmail.com"
                  className="w-full min-h-[46px] px-3.5 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="admin-password" className="block text-xs font-bold text-[#112418]">
                    پاس ورڈ
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={handlePasswordReset}
                      className="text-xs font-semibold text-[#15803D] hover:underline"
                    >
                      پاس ورڈ بھول گئے؟
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[46px] pl-11 pr-3.5 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 left-0 px-3 flex items-center text-[#5C7866] hover:text-[#112418]"
                    aria-label={showPassword ? 'پاس ورڈ چھپائیں' : 'پاس ورڈ دکھائیں'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authError && (
                <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-3.5 py-2.5 text-xs font-medium leading-relaxed">
                  {authError}
                </div>
              )}

              {infoMsg && (
                <div className="bg-[#ECF5EE] border border-[#86EFAC] text-[#14532D] rounded-xl px-3.5 py-2.5 text-xs font-medium leading-relaxed">
                  {infoMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] bg-[#15803D] text-white text-sm font-bold rounded-xl hover:bg-[#166534] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {loading
                    ? 'پراسیس ہو رہا ہے...'
                    : mode === 'login'
                      ? 'آئی ڈی اور پاس ورڈ سے لاگ ان کریں'
                      : 'نیا ایڈمن پاس ورڈ سیٹ کریں'}
                </span>
              </button>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#E2EFE5]" />
              <span className="shrink-0 px-3 text-xs text-[#5C7866]">یا</span>
              <div className="flex-grow border-t border-[#E2EFE5]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full min-h-[46px] bg-[#ECF5EE] text-[#15803D] border border-[#C6E0CC] text-xs font-bold rounded-xl hover:bg-[#DCFCE7] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>گوگل آئی ڈی سے براہِ راست لاگ ان کریں</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
