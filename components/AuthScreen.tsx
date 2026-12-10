
import React, { useState } from 'react';
import { authenticateUser, registerUser, loginUser } from '../services/storageService';
import { User, Lock, Mail, ArrowRight, CheckCircle2, Flame, BellRing, BarChart3, Apple } from 'lucide-react';

interface AuthScreenProps {
  onLogin: () => void;
}

const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin }) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      if (mode === 'signup') {
        if (!formData.name || !formData.email || !formData.password) {
          throw new Error("All fields are required");
        }
        const user = registerUser(formData.name, formData.email, formData.password);
        loginUser(user.id);
      } else {
        if (!formData.email || !formData.password) {
          throw new Error("Email and password required");
        }
        const user = authenticateUser(formData.email, formData.password);
        loginUser(user.id);
      }
      onLogin();
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    }
  };

  const handleSocialLogin = (type: 'google' | 'apple') => {
    // Simulation of social login
    try {
        const dummyEmail = `user_${Date.now()}@${type}.com`;
        const user = registerUser(`${type} User`, dummyEmail, 'social_pass', type);
        loginUser(user.id);
        onLogin();
    } catch (e) {
        // If already exists, try logging in (simplified for demo)
        alert("Social login simulation: User created or logged in.");
    }
  };

  const inputWrap = 'relative';
  const iconCls = 'absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none';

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
        <p className="relative text-xs text-white/50">Your data stays on this device.</p>
      </div>

      {/* Form */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12">
        <div className="w-full max-w-sm mx-auto">
          <div className="mb-10 text-center lg:text-left">
            <div className="mx-auto lg:mx-0 mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-secondary text-white shadow-lift lg:hidden">
              <CheckCircle2 size={28} />
            </div>
            <h1 className="text-[28px] font-bold tracking-tight text-slate-900 dark:text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {mode === 'login' ? 'Sign in to continue your routine.' : 'Start building better habits today.'}
            </p>
          </div>

          <div className="mb-6 flex rounded-xl bg-slate-200/60 p-1 dark:bg-white/[0.06]">
            {(['login', 'signup'] as const).map(m => (
              <button key={m} onClick={() => { setMode(m); setError(''); }}
                className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition-all ${mode === m ? 'bg-white text-slate-900 shadow-sm dark:bg-white/10 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}>
                {m === 'login' ? 'Sign in' : 'Sign up'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div className={inputWrap}>
                <User className={iconCls} size={18} />
                <input type="text" placeholder="Full Name" autoComplete="name" value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})} className="field !pl-11" />
              </div>
            )}
            <div className={inputWrap}>
              <Mail className={iconCls} size={18} />
              <input type="email" placeholder="Email Address" autoComplete="email" value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})} className="field !pl-11" />
            </div>
            <div className={inputWrap}>
              <Lock className={iconCls} size={18} />
              <input type="password" placeholder="Password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={formData.password}
                onChange={e => setFormData({...formData, password: e.target.value})} className="field !pl-11" />
            </div>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-center text-sm font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">{error}</p>}

            <button type="submit" className="btn-primary w-full !mt-5">
              {mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={18} />
            </button>
          </form>

          <div className="my-8 flex items-center gap-4">
            <div className="h-px flex-1 bg-slate-200 dark:bg-white/10"></div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Or continue with</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-white/10"></div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => handleSocialLogin('google')} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]">
              <span className="text-base font-bold">G</span> Google
            </button>
            <button onClick={() => handleSocialLogin('apple')} className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]">
              <Apple size={17} /> Apple
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthScreen;
