import type { Snapshot } from '../types';

export function EventTimeline({ snapshot }: { snapshot: Snapshot | undefined }) {
  const getEventStyle = (event: string) => {
    switch (event) {
      case 'task_started':
        return { color: 'text-blue-400', icon: '▶', bg: 'bg-blue-500/10' };
      case 'task_completed':
        return { color: 'text-emerald-400', icon: '✓', bg: 'bg-emerald-500/10' };
      case 'task_failed':
        return { color: 'text-rose-400', icon: '✗', bg: 'bg-rose-500/10' };
      default:
        return { color: 'text-slate-400', icon: '●', bg: 'bg-slate-800' };
    }
  };

  return (
    <section className="bg-slate-900/60 rounded-xl border border-slate-800 p-4">
      <h2 className="text-base font-medium mb-3">Recent Events</h2>
      <div className="space-y-2 max-h-[360px] overflow-auto">
        {(snapshot?.events ?? [])
          .slice(-15)
          .reverse()
          .map((e, i) => {
            const style = getEventStyle(e.event);
            return (
              <div
                key={i}
                className={`text-sm rounded-lg border border-slate-800 px-3 py-2 ${style.bg}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`${style.color} font-medium`}>{style.icon}</span>
                  <span className="text-slate-500 text-xs">
                    {new Date(e.timestamp).toLocaleTimeString()}
                  </span>
                  <span className={`font-medium ${style.color}`}>{e.event}</span>
                </div>
                <div className="mt-1 ml-6 text-xs text-slate-400">
                  Task: <span className="text-slate-300">{e.taskKey}</span>
                </div>
                {e.description && (
                  <div className="mt-1 ml-6 text-xs text-slate-500 truncate">
                    {e.description}
                  </div>
                )}
              </div>
            );
          })}
        {(snapshot?.events ?? []).length === 0 && (
          <div className="text-center text-slate-500 py-8">
            No events yet
          </div>
        )}
      </div>
    </section>
  );
}

