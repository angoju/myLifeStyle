import React, { useRef, useState } from 'react';
import { Camera, Check, Eye, EyeOff, KeyRound, Loader2, Trash2, UserRound } from 'lucide-react';
import { Sheet } from './HabitActions';
import { User } from '../types';
import { getSettings, saveSettings } from '../services/storageService';
import { changePassword, updateDisplayName, validatePassword } from '../services/authService';

// Crops the picked image to a centred square and shrinks it to a small JPEG,
// so it can be kept with the account's settings and synced to other devices.
const toAvatar = (file: File, size = 256): Promise<string> => new Promise((resolve, reject) => {
  if (!file.type.startsWith('image/')) return reject(new Error('Please pick an image file.'));
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    URL.revokeObjectURL(url);
    resolve(canvas.toDataURL('image/jpeg', 0.82));
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Couldn't read that image. Try a JPG or PNG.")); };
  img.src = url;
});

export const Avatar: React.FC<{ user: User; className?: string }> = ({ user, className = 'h-14 w-14 text-xl' }) =>
  user.avatar ? (
    <img src={user.avatar} alt="" className={`${className} shrink-0 rounded-2xl object-cover shadow-lift`} />
  ) : (
    <div className={`${className} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-secondary font-bold text-white shadow-lift`}>
      {user.name.charAt(0).toUpperCase()}
    </div>
  );

const PasswordField: React.FC<{ label: string; value: string; onChange: (v: string) => void; auto: string }> = ({ label, value, onChange, auto }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} placeholder={label} aria-label={label} autoComplete={auto} className="field !pr-11" />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 icon-btn !h-8 !w-8">
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
};

const ProfileSheet: React.FC<{ user: User; onClose: () => void; onChanged: (patch: Partial<User>) => void }> = ({ user, onClose, onChanged }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState<string | undefined>(user.avatar);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isEmail = user.authType === 'email';

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { setAvatar(await toAvatar(f)); setMsg(null); } catch (err) { setMsg({ ok: false, text: (err as Error).message }); }
  };

  const dirty = name.trim() !== user.name || avatar !== user.avatar;
  const save = async () => {
    if (!name.trim()) { setMsg({ ok: false, text: 'Please enter your name.' }); return; }
    setBusy(true); setMsg(null);
    try {
      if (name.trim() !== user.name) await updateDisplayName(name);
      if (avatar !== user.avatar) {
        const s = getSettings();
        if (avatar) s.avatar = avatar; else delete s.avatar;
        saveSettings(s);
      }
      onChanged({ name: name.trim(), avatar });
      setMsg({ ok: true, text: 'Profile updated.' });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally { setBusy(false); }
  };

  const savePassword = async () => {
    setPwMsg(null);
    if (!cur) return setPwMsg({ ok: false, text: 'Enter your current password.' });
    const bad = validatePassword(next);
    if (bad) return setPwMsg({ ok: false, text: bad });
    if (next !== again) return setPwMsg({ ok: false, text: "New passwords don't match." });
    setPwBusy(true);
    try {
      await changePassword(user.email, cur, next);
      setCur(''); setNext(''); setAgain('');
      setPwMsg({ ok: true, text: 'Password changed.' });
    } catch (err) {
      setPwMsg({ ok: false, text: (err as Error).message });
    } finally { setPwBusy(false); }
  };

  const note = (m: { ok: boolean; text: string } | null) => m && (
    <p role="status" className={`mt-2 text-xs font-semibold ${m.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{m.text}</p>
  );

  return (
    <Sheet title="Edit profile" subtitle={user.email} onClose={onClose}>
      <div className="max-h-[70dvh] overflow-y-auto -mx-1 px-1">
        <div className="flex items-center gap-4">
          <button onClick={() => fileRef.current?.click()} aria-label="Change photo" className="group relative">
            <Avatar user={{ ...user, name: name || user.name, avatar }} className="h-20 w-20 text-3xl" />
            <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white ring-4 ring-white transition group-active:scale-90 dark:ring-card"><Camera size={15} /></span>
          </button>
          <div className="flex flex-col items-start gap-1.5">
            <button onClick={() => fileRef.current?.click()} className="text-sm font-semibold text-primary hover:underline dark:text-primary-400">{avatar ? 'Change photo' : 'Add a photo'}</button>
            {avatar && <button onClick={() => setAvatar(undefined)} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-red-500"><Trash2 size={12} /> Remove photo</button>}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pick} />
        </div>

        <label className="field-label mt-5">Name</label>
        <div className="relative">
          <UserRound size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={name} onChange={e => setName(e.target.value)} maxLength={60} autoComplete="name" aria-label="Name" className="field !pl-10" />
        </div>
        <button onClick={save} disabled={!dirty || busy} className="btn-primary mt-4 w-full disabled:opacity-50">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} strokeWidth={2.5} />} Save profile
        </button>
        {note(msg)}

        {isEmail && (
          <div className="mt-6 border-t border-slate-100 pt-5 dark:border-white/[0.06]">
            {!pwOpen ? (
              <button onClick={() => setPwOpen(true)} className="btn-ghost w-full"><KeyRound size={16} /> Change password</button>
            ) : (
              <div className="space-y-2.5">
                <p className="field-label !mb-1">Change password</p>
                <PasswordField label="Current password" value={cur} onChange={setCur} auto="current-password" />
                <PasswordField label="New password" value={next} onChange={setNext} auto="new-password" />
                <PasswordField label="Confirm new password" value={again} onChange={setAgain} auto="new-password" />
                <p className="text-[11px] text-slate-400">At least 8 characters, with letters and numbers.</p>
                <div className="flex gap-2.5 pt-1">
                  <button onClick={() => { setPwOpen(false); setPwMsg(null); setCur(''); setNext(''); setAgain(''); }} className="btn-ghost">Cancel</button>
                  <button onClick={savePassword} disabled={pwBusy} className="btn-primary flex-1 disabled:opacity-50">
                    {pwBusy ? <Loader2 size={18} className="animate-spin" /> : <KeyRound size={16} />} Update password
                  </button>
                </div>
                {note(pwMsg)}
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
};

export default ProfileSheet;
