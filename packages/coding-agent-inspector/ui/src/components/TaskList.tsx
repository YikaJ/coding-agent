import { StatusBadge } from './StatusBadge';
import type { Snapshot, TaskInfo } from '../types';

export function TaskList({ snapshot }: { snapshot: Snapshot | undefined }) {
  // 按层级和父子关系组织任务
  const tasks = snapshot?.tasks ?? [];
  
  // 计算每个任务的缩进样式
  const getIndentClass = (level?: number) => {
    const indent = (level ?? 0) * 16; // 每层级缩进 16px
    return { paddingLeft: `${indent + 12}px` };
  };

  // 添加层级指示器
  const getLevelIndicator = (level?: number) => {
    if (!level || level === 0) return null;
    return (
      <span className="text-slate-600 mr-2" style={{ marginLeft: '-12px' }}>
        {'└─ '.repeat(1)}
      </span>
    );
  };

  // 按照原始顺序显示任务（保持 TaskRepository 的注册顺序）
  const sortedTasks = [...tasks];

  return (
    <section className="lg:col-span-2 bg-slate-900/60 rounded-xl border border-slate-800 p-4">
      <h2 className="text-base font-medium mb-3">Tasks</h2>
      <div className="space-y-1">
        {sortedTasks.map((t) => (
          <div
            key={t.taskKey}
            className="flex items-center justify-between rounded-lg bg-slate-900 border border-slate-800 py-2"
            style={getIndentClass(t.level)}
          >
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium flex items-center">
                {getLevelIndicator(t.level)}
                <span className={t.level ? 'text-slate-300' : 'text-slate-100'}>
                  {t.taskKey}
                </span>
                {t.level !== undefined && t.level > 0 && (
                  <span className="ml-2 text-xs text-slate-600">L{t.level}</span>
                )}
              </div>
              <div className="text-xs text-slate-400 mt-1">{t.description}</div>
            </div>
            <div className="ml-3 flex-shrink-0">
              <StatusBadge state={t.state} />
            </div>
          </div>
        ))}
        {sortedTasks.length === 0 && (
          <div className="text-center text-slate-500 py-8">
            No tasks available. Waiting for SDK to initialize...
          </div>
        )}
      </div>
    </section>
  );
}

