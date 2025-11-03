import { Snapshot } from '../types';

interface SdkSelectorProps {
  snapshots: Snapshot[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}

export function SdkSelector({ snapshots, selectedIndex, onSelect }: SdkSelectorProps) {
  if (snapshots.length === 0) {
    return (
      <div className="text-sm text-slate-500">
        No SDK instances connected
      </div>
    );
  }

  if (snapshots.length === 1) {
    // 只有一个实例时，不显示选择器
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-slate-500">SDK Instance:</span>
      <select
        value={selectedIndex}
        onChange={(e) => onSelect(Number(e.target.value))}
        className="bg-slate-800 border border-slate-700 rounded px-3 py-1 text-sm focus:outline-none focus:border-slate-600"
      >
        {snapshots.map((snapshot, index) => {
          const completedTasks = snapshot.tasks.filter(t => t.state === 'completed').length;
          const totalTasks = snapshot.tasks.length;
          const progress = totalTasks > 0 ? `${completedTasks}/${totalTasks}` : '0/0';
          const status = snapshot.connected ? '●' : '○';
          
          return (
            <option key={`${snapshot.toolName}-${snapshot.processId}`} value={index}>
              {status} {snapshot.toolName} ({snapshot.processId.slice(0, 8)}...) - {progress}
            </option>
          );
        })}
      </select>
    </div>
  );
}

