import type { TaskState } from '../types';

export function StatusBadge({ state }: { state: TaskState }) {
  const color =
    state === 'completed'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-600/40'
      : state === 'running'
        ? 'bg-amber-500/20 text-amber-300 border-amber-600/40'
        : state === 'failed'
          ? 'bg-rose-500/20 text-rose-300 border-rose-600/40'
          : 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  return (
    <span className={`text-xs px-2 py-1 rounded border ${color}`}>{state}</span>
  );
}

