import { Snapshot } from '../types';
import { SdkSelector } from './SdkSelector';

interface HeaderProps {
  connected: boolean;
  snapshot?: Snapshot;
  allSnapshots: Snapshot[];
  selectedIndex: number;
  onSelectSnapshot: (index: number) => void;
}

export function Header({ 
  connected, 
  snapshot, 
  allSnapshots, 
  selectedIndex, 
  onSelectSnapshot
}: HeaderProps) {
  // UI ↔ Server 连接状态
  const uiConnected = connected;
  // SDK ↔ Server 连接状态（使用当前选中的快照）
  const sdkConnected = snapshot?.connected ?? false;
  
  // 格式化连接时间
  const formatConnectedAt = (timestamp?: number) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('zh-CN', { hour12: false });
  };

  return (
    <header className="border-b border-slate-800 px-6 py-4">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-xl font-semibold">Coding Agent Inspector</h1>
        <div className="flex items-center gap-4">
          {/* SDK 实例数量 */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Instances:</span>
            <div className="text-sm font-medium text-slate-300">
              {allSnapshots.length}
            </div>
          </div>
          
          {/* SDK ↔ Server 连接状态 */}
          {snapshot && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">SDK:</span>
              <div className={`text-sm font-medium ${sdkConnected ? 'text-emerald-400' : 'text-rose-400'}`}>
                {sdkConnected ? '● Connected' : '○ Disconnected'}
              </div>
            </div>
          )}
          
          {/* UI ↔ Server 连接状态 */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">UI:</span>
            <div className={`text-sm font-medium ${uiConnected ? 'text-emerald-400' : 'text-rose-400'}`}>
              {uiConnected ? '● Connected' : '○ Disconnected'}
            </div>
          </div>
        </div>
      </div>
      
      {/* 第二行：SDK 选择器和当前实例信息 */}
      {snapshot && (
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-4">
            <div className="text-slate-400">
              <span className="text-slate-500">Tool:</span> <span className="text-slate-300">{snapshot.toolName}</span>
            </div>
            <div className="text-slate-400">
              <span className="text-slate-500">Process ID:</span> <span className="text-slate-300 font-mono text-xs">{snapshot.processId}</span>
            </div>
            {snapshot.connectedAt && (
              <div className="text-slate-400">
                <span className="text-slate-500">Connected at:</span> <span className="text-slate-300">{formatConnectedAt(snapshot.connectedAt)}</span>
              </div>
            )}
          </div>
          
          <SdkSelector 
            snapshots={allSnapshots} 
            selectedIndex={selectedIndex} 
            onSelect={onSelectSnapshot}
          />
        </div>
      )}
    </header>
  );
}

