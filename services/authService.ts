import type { Session, User as SupaUser } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import { User } from '../types';

// Thin wrapper over Supabase Auth with friendlier error messages.

const redirectUrl = () => `${window.location.origin}/`;

export const toAppUser = (u: SupaUser): User => {
  const meta = (u.user_metadata || {}) as Record<string, string>;
  const email = u.email || '';
  const provider = (u.app_metadata?.provider as string) || 'email';
  return {
    id: u.id,
    email,
    name: meta.full_name || meta.name || email.split('@')[0] || 'Friend',
    authType: provider === 'google' ? 'google' : provider === 'apple' ? 'apple' : 'email',
    createdAt: u.created_at ? Date.parse(u.created_at) : Date.now(),
  };
};

const friendly = (msg?: string): string => {
  const m = (msg || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the link.';
  if (m.includes('user already registered') || m.includes('already been registered')) return 'An account with this email already exists. Try signing in.';
  if (m.includes('password should be at least') || m.includes('weak password')) return 'Please choose a stronger password (at least 8 characters, mixing letters and numbers).';
  if (m.includes('should be different')) return 'New password must be different from your current one.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Please wait a minute and try again.';
  if (m.includes('unable to validate email') || m.includes('invalid email')) return 'Please enter a valid email address.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Could not reach the server. Check your internet connection.';
  return msg || 'Something went wrong. Please try again.';
};

const need = () => {
  if (!supabase) throw new Error('Sign-in is not configured yet.');
  return supabase;
};

export const getSession = async (): Promise<Session | null> => {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
};

export const signIn = async (email: string, password: string) => {
  const { error } = await need().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(friendly(error.message));
};

// Returns true when the account still needs email confirmation.
export const signUp = async (name: string, email: string, password: string): Promise<boolean> => {
  const { data, error } = await need().auth.signUp({
    email: email.trim(),
    password,
    options: { data: { full_name: name.trim() }, emailRedirectTo: redirectUrl() },
  });
  if (error) throw new Error(friendly(error.message));
  // Supabase returns a user with no identities when the email is already registered.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error(friendly('User already registered'));
  }
  return !data.session;
};

export const resendConfirmation = async (email: string) => {
  const { error } = await need().auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: redirectUrl() } });
  if (error) throw new Error(friendly(error.message));
};

export const sendPasswordReset = async (email: string) => {
  const { error } = await need().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl() });
  if (error) throw new Error(friendly(error.message));
};

export const updatePassword = async (password: string) => {
  const { error } = await need().auth.updateUser({ password });
  if (error) throw new Error(friendly(error.message));
};

// Checks the current password before setting a new one.
export const changePassword = async (email: string, current: string, next: string) => {
  const { error: authErr } = await need().auth.signInWithPassword({ email, password: current });
  if (authErr) throw new Error(authErr.message.toLowerCase().includes('invalid login') ? 'Current password is incorrect.' : friendly(authErr.message));
  const { error } = await need().auth.updateUser({ password: next });
  if (error) throw new Error(friendly(error.message));
};

export const updateDisplayName = async (name: string) => {
  const { error } = await need().auth.updateUser({ data: { full_name: name.trim() } });
  if (error) throw new Error(friendly(error.message));
};

export const signInWithGoogle = async () => {
  const { error } = await need().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectUrl() } });
  if (error) throw new Error(friendly(error.message));
};

export const signOut = async () => {
  if (!supabase) return;
  await supabase.auth.signOut();
};

export const deleteMyAccount = async () => {
  const { error } = await need().rpc('delete_user');
  if (error) throw new Error(friendly(error.message));
  await need().auth.signOut();
};

export const validatePassword = (pw: string): string | null => {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return 'Use both letters and numbers in your password.';
  return null;
};

// Asks Supabase which sign-in providers are switched on, so the Google button only shows when it will work.
export const isGoogleEnabled = async (): Promise<boolean> => {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (!res.ok) return false;
    const s = await res.json();
    return Boolean(s?.external?.google);
  } catch {
    return false;
  }
};
