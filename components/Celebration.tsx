import React, { useEffect, useMemo } from 'react';
import { Trophy, PartyPopper } from 'lucide-react';

export type CelebrationKind =
  | { type: 'category'; name: string; count: number }
  | { type: 'day'; count: number; streak?: number | null }
  | { type: 'badge'; emoji: string; title: string; desc: string; level?: number };

const COLORS = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#facc15'];

// DOM confetti: a few dozen absolutely positioned pieces animated with CSS (see index.html).
const Confetti: React.FC<{ pieces: number; spread: number }> = ({ pieces, spread }) => {
  const bits = useMemo(() => Array.from({ length: pieces }, (_, i) => ({
    x: (Math.random() - 0.5) * spread,
    y: -(140 + Math.random() * 220),
    r: Math.random() * 720 - 360,
    d: 0.9 + Math.random() * 0.9,
    delay: Math.random() * 0.15,
    c: COLORS[i % COLORS.length],
    w: 6 + Math.random() * 6,
    round: Math.random() > 0.6,
  })), [pieces, spread]);
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2">
      {bits.map((b, i) => (
        <span key={i} className="confetti-bit"
          style={{ '--x': `${b.x}px`, '--y': `${b.y}px`, '--r': `${b.r}deg`, animationDuration: `${b.d}s`, animationDelay: `${b.delay}s`,
            background: b.c, width: b.w, height: b.round ? b.w : b.w * 0.45, borderRadius: b.round ? 9999 : 2 } as React.CSSProperties} />
      ))}
    </div>
  );
};

const Celebration: React.FC<{ kind: CelebrationKind; onDone: () => void }> = ({ kind, onDone }) => {
  const big = kind.type !== 'category';
  useEffect(() => {
    navigator.vibrate?.(big ? [30, 40, 30] : 20);
    const t = window.setTimeout(onDone, big ? 4200 : 2600);
    return () => window.clearTimeout(t);
  }, [big, onDone]);

  return (
    <div className={`fixed inset-0 z-[80] flex justify-center ${big ? 'items-center bg-slate-900/45 backdrop-blur-[2px] animate-in fade-in' : 'pointer-events-none items-start pt-24'}`}
      onClick={big ? onDone : undefined} role="status" aria-live="polite">
      <div className="relative">
        <Confetti pieces={big ? 70 : 34} spread={big ? 520 : 320} />
        {kind.type === 'badge' ? (
          <div className="celebrate-pop relative mx-6 w-[19rem] overflow-hidden rounded-3xl bg-white p-6 text-center shadow-2xl dark:bg-card">
            <div className="celebrate-rays" />
            <div className="relative mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-fuchsia-500 text-4xl shadow-lg shadow-fuchsia-500/30 trophy-bounce">
              {kind.emoji}
            </div>
            <p className="relative text-[11px] font-bold uppercase tracking-widest text-fuchsia-500">{kind.level ? 'Level up!' : 'Badge unlocked'}</p>
            <h3 className="relative mt-0.5 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">{kind.title}</h3>
            <p className="relative mt-1 text-sm text-slate-500 dark:text-slate-400">{kind.desc}</p>
            <p className="relative mt-4 text-[11px] text-slate-400">Tap anywhere to continue</p>
          </div>
        ) : kind.type === 'day' ? (
          <div className="celebrate-pop relative mx-6 w-[19rem] overflow-hidden rounded-3xl bg-white p-6 text-center shadow-2xl dark:bg-card">
            <div className="celebrate-rays" />
            <div className="relative mx-auto mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-white shadow-lg shadow-orange-500/30 trophy-bounce">
              <Trophy size={38} strokeWidth={2.2} />
            </div>
            <h3 className="relative text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">Perfect day!</h3>
            <p className="relative mt-1 text-sm text-slate-500 dark:text-slate-400">All {kind.count} done for today. You showed up for yourself.</p>
            {kind.streak ? <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">🔥 {kind.streak} day streak</p> : null}
            <p className="relative mt-4 text-[11px] text-slate-400">Tap anywhere to continue</p>
          </div>
        ) : (
          <div className="celebrate-pop relative flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-2xl ring-1 ring-emerald-200 dark:bg-card dark:ring-emerald-500/30">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white"><PartyPopper size={20} /></span>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{kind.name} complete!</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">All {kind.count} done. Keep going.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Celebration;
