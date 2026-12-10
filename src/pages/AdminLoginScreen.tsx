import { Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest, ApiError } from '../lib/api';
import type { StorageMode } from '../types/store';
import { STORE_NAME_URDU, STORE_SUBTITLE_URDU } from '../utils/formatters';

interface AdminLoginScreenProps {
  onAuthenticated: (payload: {
    token: string;
    adminId: string;
    storageMode: StorageMode;
  }) => void;
}

interface AuthStatusResponse {
  hasConfiguredEnvPassword: boolean;
  hasClaimedAdmin: boolean;
  storageMode: StorageMode;
}

export function AdminLoginScreen({ onAuthenticated }: AdminLoginScreenProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsFirstRunSetup, setNeedsFirstRunSetup] = useState(false);

  const [adminId, setAdminId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      try {
        const res = await apiRequest<AuthStatusResponse>('/api/auth/status');
        if (!active) return;
        setNeedsFirstRunSetup(!res.hasConfiguredEnvPassword && !res.hasClaimedAdmin);
      } catch {
        if (active) {
          setErrorMsg('سرور سے رابطہ نہیں ہو سکا۔ براہِ کرم صفحہ ریفریش کریں۔');
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    }
    loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const cleanId = adminId.trim();
    if (!cleanId) {
      setErrorMsg('براہِ کرم ایڈمن آئی ڈی درج کریں۔');
      return;
    }
    if (!password) {
      setErrorMsg('براہِ کرم پاس ورڈ درج کریں۔');
      return;
    }

    if (needsFirstRunSetup) {
      if (cleanId.length < 3) {
        setErrorMsg('ایڈمن آئی ڈی کم از کم 3 حروف کی ہونی چاہیے۔');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('پاس ورڈ کم از کم 6 حروف یا ہندسوں کا ہونا چاہیے۔');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('دونوں پاس ورڈ آپس میں میل نہیں کھاتے۔');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsFirstRunSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await apiRequest<{
        token: string;
        adminId: string;
        storageMode: StorageMode;
      }>(endpoint, {
        method: 'POST',
        body: { adminId: cleanId, password },
      });

      onAuthenticated({
        token: res.token,
        adminId: res.adminId,
        storageMode: res.storageMode,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('لاگ ان میں دشواری پیش آئی۔ براہِ کرم دوبارہ کوشش کریں۔');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6FAF6] flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-md bg-white border border-[#D5E6D8] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-1.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ECF5EE] border border-[#C6E0CC] flex items-center justify-center text-[#15803D]">
            {needsFirstRunSetup ? (
              <ShieldCheck className="w-7 h-7" />
            ) : (
              <Lock className="w-7 h-7" />
            )}
          </div>
          <h1 className="font-display-urdu text-2xl font-bold text-[#0F291A]">
            {STORE_NAME_URDU} — ایڈمن پینل
          </h1>
          <p className="text-sm text-[#4A6B55]">
            {needsFirstRunSetup
              ? 'پہلی بار استعمال کے لیے اپنی ایڈمن آئی ڈی اور پاس ورڈ مقرر کریں۔'
              : `${STORE_SUBTITLE_URDU} کے آرڈرز، اسٹاک، سیل، خرید، اُدھار کھاتہ اور منافع دیکھنے کے لیے لاگ ان کریں۔`}
          </p>
        </div>

        {statusLoading ? (
          <div className="py-6 text-center text-sm text-[#4A6B55]">لوڈ ہو رہا ہے...</div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1">
              <label htmlFor="admin-id" className="block text-xs font-bold text-[#112418]">
                ایڈمن آئی ڈی
              </label>
              <input
                id="admin-id"
                type="text"
                dir="ltr"
                required
                value={adminId}
                onChange={(e) => setAdminId(e.target.value)}
                placeholder="مثال: admin یا wakeelahmedsaeed@gmail.com"
                className="w-full min-h-[46px] px-3.5 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#15803D]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="admin-password" className="block text-xs font-bold text-[#112418]">
                پاس ورڈ
              </label>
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

            {needsFirstRunSetup && (
              <div className="space-y-1">
                <label htmlFor="admin-password-confirm" className="block text-xs font-bold text-[#112418]">
                  پاس ورڈ کی تصدیق کریں
                </label>
                <input
                  id="admin-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[46px] px-3.5 py-2 bg-[#FAFDF9] border border-[#C6E0CC] rounded-xl text-sm text-left focus:outline-none focus:ring-2 focus:ring-[#15803D]"
                />
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-3.5 py-2.5 text-xs font-medium leading-relaxed"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] bg-[#15803D] text-white text-sm font-bold rounded-xl hover:bg-[#166534] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              <span>
                {submitting
                  ? 'پراسیس ہو رہا ہے...'
                  : needsFirstRunSetup
                    ? 'ایڈمن اکاؤنٹ محفوظ کریں اور کھولیں'
                    : 'لاگ ان کریں'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
