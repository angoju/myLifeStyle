import { supabase } from './supabaseClient';

// Admin calls. Each one is a database function (supabase/admin.sql) that checks on the
// server that the signed-in user is an admin, so hiding the UI is only for convenience.

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  provider: string;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  banned_until: string | null;
  is_admin: boolean;
  habits: number;
  logs: number;
  last_log_date: string | null;
  synced_at: string | null;
  devices: number;
}

export interface AdminAction { action: 'delete' | 'suspend' | 'restore'; target_email: string; at: string }

const call = async <T>(fn: string, args?: Record<string, unknown>): Promise<T> => {
  if (!supabase) throw new Error('Sign-in is not configured.');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message === 'forbidden' ? 'Only admins can do this.' : error.message);
  return data as T;
};

// False (not an error) when admin.sql hasn't been run yet or the user isn't an admin.
export const checkIsAdmin = async (): Promise<boolean> => {
  try { return Boolean(await call<boolean>('is_admin')); } catch { return false; }
};

export const listUsers = () => call<AdminUser[]>('admin_list_users').then(r => r ?? []);
export const recentActions = () => call<AdminAction[]>('admin_recent_actions').then(r => r ?? []);
export const deleteUser = (id: string) => call<void>('admin_delete_user', { p_user: id });
export const setSuspended = (id: string, suspended: boolean) => call<void>('admin_set_suspended', { p_user: id, p_suspended: suspended });

export const isSuspended = (u: AdminUser) => Boolean(u.banned_until && Date.parse(u.banned_until) > Date.now());

export interface ClientError { at: string; email: string | null; message: string; stack: string | null; url: string | null; version: string | null; agent: string | null }
// Empty (not an error) until supabase/monitoring.sql has been run.
export const recentErrors = () => call<ClientError[]>('admin_recent_errors').then(r => r ?? []).catch(() => [] as ClientError[]);
