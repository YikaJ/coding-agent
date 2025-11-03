import type { Snapshot } from '../types';

export function EventTimeline({ snapshot }: { snapshot: Snapshot | undefined }) {
  return (
    <section className="bg-slate-900/60 rounded-xl border border-slate-800 p-4">
      <h2 className="text-base font-medium mb-3">Recent Events</h2>
      <div className="space-y-2 max-h-[360px] overflow-auto">
        {(snapshot?.events ?? [])
          .slice(-15)
          .reverse()
          .map((e, i) => (
            <div
              key={i}
              className="text-sm flex items-center justify-between rounded-lg bg-slate-900 border border-slate-800 px-3 py-2"
            >
              <div>
                <span className="mr-2 opacity-60">
                  {new Date(e.timestamp).toLocaleTimeString()}
                </span>
                <span className="font-medium">{e.event}</span>
                <span className="ml-2 text-slate-400">{e.taskKey}</span>
              </div>
            </div>
          ))}
      </div>
    </section>
  );
}

