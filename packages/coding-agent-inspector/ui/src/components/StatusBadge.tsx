import type { TaskState } from '../types';

export function StatusBadge({ state }: { state: TaskState }) {
  const getStateDisplay = (state: TaskState): { color: string; label: string; animated?: boolean } => {
    switch (state) {
      case 'completed':
        return { color: 'bg-emerald-500/20 text-emerald-300 border-emerald-600/40', label: 'completed' };
      case 'failed':
        return { color: 'bg-rose-500/20 text-rose-300 border-rose-600/40', label: 'failed' };
      case 'action_executing':
        return { color: 'bg-blue-500/20 text-blue-300 border-blue-600/40', label: 'action executing', animated: true };
      case 'waiting_submit':
        return { color: 'bg-yellow-500/20 text-yellow-300 border-yellow-600/40', label: 'waiting submit' };
      case 'validating':
        return { color: 'bg-purple-500/20 text-purple-300 border-purple-600/40', label: 'validating' };
      case 'waiting_approval':
        return { color: 'bg-orange-500/20 text-orange-300 border-orange-600/40', label: 'waiting approval' };
      case 'running':
        return { color: 'bg-amber-500/20 text-amber-300 border-amber-600/40', label: 'running' };
      case 'pending':
      default:
        return { color: 'bg-slate-700/40 text-slate-300 border-slate-600/40', label: 'pending' };
    }
  };

  const { color, label, animated } = getStateDisplay(state);
  
  return (
    <span className={`text-xs px-2 py-1 rounded border ${color} ${animated ? 'animate-pulse' : ''}`}>
      {label}
    </span>
  );
}

