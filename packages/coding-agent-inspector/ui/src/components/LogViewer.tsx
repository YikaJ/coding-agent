import type { Snapshot } from '../types';

export function LogViewer({ snapshot }: { snapshot: Snapshot | undefined }) {
  const logs = snapshot?.logs ?? [];
  
  return (
    <section className="lg:col-span-3 bg-slate-900/60 rounded-xl border border-slate-800 p-4">
      <h2 className="text-base font-medium mb-3">Logs (TOOL)</h2>
      <div className="space-y-1 max-h-[280px] overflow-auto font-mono text-xs">
        {logs.length === 0 ? (
          <div className="text-center text-slate-500 py-8">
            <p>No logs yet.</p>
            <p className="text-xs mt-2">Logs will appear when tasks execute.</p>
            <p className="text-xs mt-1 text-slate-600">
              (Only TOOL-tagged logs are shown here, including MCP requests/responses)
            </p>
          </div>
        ) : (
          logs
            .slice(-50)
            .reverse()
            .map((l, i) => (
              <div
                key={i}
                className="px-3 py-1 rounded bg-slate-900 border border-slate-800"
              >
                <span className="opacity-60 mr-2">
                  {new Date(l.timestamp).toLocaleTimeString()}
                </span>
                <span className="text-emerald-400 mr-2">[{l.tag}]</span>
                <span className="whitespace-pre-wrap break-all">{l.message}</span>
              </div>
            ))
        )}
      </div>
    </section>
  );
}

