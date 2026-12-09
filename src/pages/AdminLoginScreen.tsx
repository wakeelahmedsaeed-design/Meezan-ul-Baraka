import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { Lock, LogIn, LogOut, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { auth, googleProvider } from '../lib/firebase';
import { STORE_NAME_URDU, STORE_SUBTITLE_URDU } from '../utils/formatters';

interface AdminLoginScreenProps {
  currentUser: User | null;
  unauthorizedEmail: string | null;
}

export function AdminLoginScreen({ currentUser, unauthorizedEmail }: AdminLoginScreenProps) {
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const handleLogin = async () => {
    setLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('لاگ ان ونڈو بند کر دی گئی۔ براہِ کرم دوبارہ کوشش کریں۔');
      } else {
        setAuthError('لاگ ان میں دشواری پیش آئی۔ براہِ کرم دوبارہ کوشش کریں۔');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  return (
    <div className="min-h-screen bg-[#F6FAF6] flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-md bg-white border border-[#D5E6D8] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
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

        {unauthorizedEmail && currentUser ? (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 text-sm text-amber-950">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">یہ آئی ڈی ایڈمن کے طور پر مجاز نہیں ہے</div>
                <div className="text-xs mt-1 font-tabular text-amber-900">{unauthorizedEmail}</div>
                <p className="text-xs mt-1.5 text-amber-800">
                  براہِ کرم دکان کے مجاز ایڈمن اکاؤنٹ سے لاگ ان کریں۔
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[44px] bg-white border border-amber-300 text-amber-900 text-xs font-bold rounded-xl hover:bg-amber-100 transition-colors flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>سائن آؤٹ کر کے دوسری آئی ڈی منتخب کریں</span>
            </button>
          </div>
        ) : null}

        {authError && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs font-medium">
            {authError}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleLogin}
          className="w-full min-h-[48px] bg-[#15803D] text-white text-sm font-bold rounded-xl hover:bg-[#166534] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <LogIn className="w-5 h-5" />
          <span>{loading ? 'لاگ ان ہو رہا ہے...' : 'ایڈمن آئی ڈی (Google) سے لاگ ان کریں'}</span>
        </button>
      </div>
    </div>
  );
}
