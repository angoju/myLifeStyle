import React, { useEffect, useState } from 'react';
import { User, Lock, Mail, ArrowRight, CheckCircle2, Flame, BellRing, BarChart3, ArrowLeft, MailCheck, Loader2, Eye, EyeOff } from 'lucide-react';
import { signIn, signUp, signInWithGoogle, sendPasswordReset, resendConfirmation, updatePassword, validatePassword, isGoogleEnabled } from '../services/authService';
import { isCloudConfigured } from '../services/supabaseClient';

type View = 'login' | 'signup' | 'forgot' | 'check-email' | 'reset-sent' | 'reset';

interface AuthScreenProps {
  // 'reset' when the user arrived from a password-reset email link.
  initialView?: View;
  onPasswordUpdated?: () => void;
}

const GoogleLogo = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
  </svg>
);

const AuthScreen: React.FC<AuthScreenProps> = ({ initialView = 'login', onPasswordUpdated }) => {
  const [view, setView] = useState<View>(initialView);
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [googleOn, setGoogleOn] = useState(false);
  useEffect(() => { isGoogleEnabled().then(setGoogleOn); }, []);

  const go = (v: View) => { setView(v); setError(''); setInfo(''); setNeedsConfirm(false); };

  const run = async (fn: () => Promise<void>) => {
    setError(''); setInfo(''); setBusy(true);
    try { await fn(); } catch (err: any) {
      const msg = err?.message || 'Something went wrong.';
      setError(msg);
      setNeedsConfirm(/confirm your email/i.test(msg));
    } finally { setBusy(false); }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const email = formData.email.trim();
    if (view === 'login') {
      if (!email || !formData.password) return setError('Please enter your email and password.');
      run(() => signIn(email, formData.password));
    } else if (view === 'signup') {
      if (!formData.name.trim() || !email || !formData.password) return setError('Please fill in all fields.');
      const pwErr = validatePassword(formData.password);
      if (pwErr) return setError(pwErr);
      run(async () => {
        const needsEmail = await signUp(formData.name, email, formData.password);
        if (needsEmail) go('check-email');
      });
    } else if (view === 'forgot') {
      if (!email) return setError('Please enter your email.');
      run(async () => { await sendPasswordReset(email); go('reset-sent'); });
    } else if (view === 'reset') {
      const pwErr = validatePassword(formData.password);
      if (pwErr) return setError(pwErr);
      run(async () => { await updatePassword(formData.password); onPasswordUpdated?.(); });
    }
  };

  const inputWrap = 'relative';
  const iconCls = 'absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none';
  const titles: Record<View, [string, string]> = {
    login: ['Welcome back', 'Sign in to continue your routine.'],
    signup: ['Create your account', 'Start building better habits today.'],
    forgot: ['Reset your password', "Enter your email and we'll send you a reset link."],
    'check-email': ['Check your email', ''],
    'reset-sent': ['Check your email', ''],
    reset: ['Choose a new password', 'Enter a new password for your account.'],
  };

  const passwordField = (placeholder: string, autoComplete: string) => (
    <div className={inputWrap}>
      <Lock className={iconCls} size={18} />
      <input type={showPw ? 'text' : 'password'} placeholder={placeholder} autoComplete={autoComplete} value={formData.password}
        onChange={e => setFormData({ ...formData, password: e.target.value })} className="field !pl-11 !pr-11" />
      <button type="button" onClick={() => setShowPw(v => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
        {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );

  return (
    <div className="min-h-[100dvh] flex bg-slate-50 dark:bg-dark">
      {/* Brand panel (desktop) */}
      <div className="relative hidden lg:flex lg:w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-primary-600 via-primary-700 to-secondary p-12 text-white">
        <div className="pointer-events-none absolute -top-32 -right-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20"><CheckCircle2 size={22} /></div>
          <span className="text-lg font-bold tracking-tight">Daily Coach</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">Small habits.<br />Big change.</h2>
          <p className="mt-4 text-white/75 leading-relaxed">Plan your routine, get reminded at the right moment, and watch your streaks grow day after day.</p>
          <div className="mt-10 space-y-4">
            {[
              { icon: BellRing, text: 'Reminders at the exact time of each habit' },
              { icon: Flame, text: 'Streaks that keep you consistent' },
              { icon: BarChart3, text: 'Insights on sleep, study and more' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 text-sm font-medium text-white/90">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15"><Icon size={17} /></div>
                {text}
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-white/50">Secure sign-in · your data syncs across your devices.</p>
      </div>

      {/* Form */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12">
        <div className="w-full max-w-sm mx-auto">
          <div className="mb-8 text-center lg:text-left">
            <div className="mx-auto lg:mx-0 mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-secondary text-white shadow-lift lg:hidden">
              <CheckCircle2 size={28} />
            </div>
            <h1 className="text-[28px] font-bold tracking-tight text-slate-900 dark:text-white">{titles[view][0]}</h1>
            {titles[view][1] && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{titles[view][1]}</p>}
          </div>

          {!isCloudConfigured && (
            <p className="mb-6 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              Sign-in isn't configured on this build yet.
            </p>
          )}

          {(view === 'check-email' || view === 'reset-sent') ? (
            <div className="surface p-6 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary dark:bg-primary/15 dark:text-primary-400"><MailCheck size={28} /></div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {view === 'check-email'
                  ? <>We sent a confirmation link to <b className="text-slate-900 dark:text-white">{formData.email.trim()}</b>. Open it to activate your account, then sign in.</>
                  : <>If an account exists for <b className="text-slate-900 dark:text-white">{formData.email.trim()}</b>, a password reset link is on its way.</>}
              </p>
              <p className="mt-3 text-xs text-slate-400">Can't find it? Check your spam folder.</p>
              {view === 'check-email' && (
                <button disabled={busy} onClick={() => run(async () => { await resendConfirmation(formData.email); setInfo('Confirmation email sent again.'); })}
                  className="mt-4 text-sm font-semibold text-primary hover:underline disabled:opacity-50 dark:text-primary-400">Resend email</button>
              )}
              {info && <p className="mt-3 text-sm font-medium text-emerald-600 dark:text-emerald-400">{info}</p>}
              {error && <p className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
              <button onClick={() => go('login')} className="btn-ghost mt-6 w-full"><ArrowLeft size={16} /> Back to sign in</button>
            </div>
          ) : (
            <>
              {(view === 'login' || view === 'signup') && (
                <div className="mb-6 flex rounded-xl bg-slate-200/60 p-1 dark:bg-white/[0.06]">
                  {(['login', 'signup'] as const).map(m => (
                    <button key={m} type="button" onClick={() => go(m)}
                      className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition-all ${view === m ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}>
                      {m === 'login' ? 'Sign in' : 'Sign up'}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
                {view === 'signup' && (
                  <div className={inputWrap}>
                    <User className={iconCls} size={18} />
                    <input type="text" placeholder="Full Name" autoComplete="name" value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })} className="field !pl-11" />
                  </div>
                )}
                {view !== 'reset' && (
                  <div className={inputWrap}>
                    <Mail className={iconCls} size={18} />
                    <input type="email" placeholder="Email Address" autoComplete="email" value={formData.email}
                      onChange={e => setFormData({ ...formData, email: e.target.value })} className="field !pl-11" />
                  </div>
                )}
                {view === 'login' && passwordField('Password', 'current-password')}
                {view === 'signup' && passwordField('Password (8+ characters, letters and numbers)', 'new-password')}
                {view === 'reset' && passwordField('New password', 'new-password')}

                {view === 'login' && (
                  <div className="flex justify-end">
                    <button type="button" onClick={() => go('forgot')} className="text-xs font-semibold text-primary hover:underline dark:text-primary-400">Forgot password?</button>
                  </div>
                )}

                {error && (
                  <div className="rounded-lg bg-red-50 px-3 py-2 text-center text-sm font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
                    {error}
                    {needsConfirm && (
                      <button type="button" onClick={() => run(async () => { await resendConfirmation(formData.email); setInfo('Confirmation email sent.'); })}
                        className="mt-1 block w-full text-xs font-semibold underline">Resend confirmation email</button>
                    )}
                  </div>
                )}
                {info && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">{info}</p>}

                <button type="submit" disabled={busy || !isCloudConfigured} className="btn-primary w-full !mt-5">
                  {busy ? <Loader2 size={18} className="animate-spin" /> : null}
                  {view === 'login' ? 'Sign in' : view === 'signup' ? 'Create account' : view === 'forgot' ? 'Send reset link' : 'Update password'}
                  {!busy && <ArrowRight size={18} />}
                </button>
              </form>

              {view === 'forgot' && (
                <button onClick={() => go('login')} className="mt-4 flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400"><ArrowLeft size={15} /> Back to sign in</button>
              )}

              {(view === 'login' || view === 'signup') && (
                <>
                  {googleOn && (<>
                  <div className="my-7 flex items-center gap-4">
                    <div className="h-px flex-1 bg-slate-200 dark:bg-white/10"></div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Or</span>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-white/10"></div>
                  </div>
                  <button type="button" disabled={busy || !isCloudConfigured} onClick={() => run(signInWithGoogle)}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]">
                    <GoogleLogo /> Continue with Google
                  </button>
                  </>)}
                  <p className="mt-6 text-center text-xs text-slate-400">
                    {view === 'signup' ? "We'll email you a link to confirm your address." : 'Your habits sync securely to your account.'}
                  </p>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuthScreen;
