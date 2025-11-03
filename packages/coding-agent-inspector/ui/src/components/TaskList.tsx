import { useState } from 'react';
import { StatusBadge } from './StatusBadge';
import { TaskDetail } from './TaskDetail';
import type { Snapshot, TaskInfo } from '../types';

export function TaskList({ snapshot }: { snapshot: Snapshot | undefined }) {
  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());
  
  // 按层级和父子关系组织任务
  const tasks = snapshot?.tasks ?? [];
  
  // 切换任务展开状态
  const toggleTask = (taskKey: string) => {
    setExpandedTasks((prev) => {
      const next = new Set(prev);
      if (next.has(taskKey)) {
        next.delete(taskKey);
      } else {
        next.add(taskKey);
      }
      return next;
    });
  };
  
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
        {sortedTasks.map((t) => {
          const isExpanded = expandedTasks.has(t.taskKey);
          const hasIOData = t.ioData && (t.ioData.input || t.ioData.actionResult || t.ioData.expectedResult);
          
          return (
            <div key={t.taskKey}>
              <div
                className={`flex items-center justify-between rounded-lg border transition-colors cursor-pointer ${
                  isExpanded 
                    ? 'bg-slate-800 border-slate-700' 
                    : 'bg-slate-900 border-slate-800 hover:bg-slate-850'
                } py-2`}
                style={getIndentClass(t.level)}
                onClick={() => toggleTask(t.taskKey)}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium flex items-center">
                    {getLevelIndicator(t.level)}
                    <span className="mr-2 text-slate-500">
                      {isExpanded ? '▼' : '▶'}
                    </span>
                    <span className={t.level ? 'text-slate-300' : 'text-slate-100'}>
                      {t.taskKey}
                    </span>
                    {t.level !== undefined && t.level > 0 && (
                      <span className="ml-2 text-xs text-slate-600">L{t.level}</span>
                    )}
                    {hasIOData && (
                      <span className="ml-2 text-xs text-blue-400">● I/O</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{t.description}</div>
                </div>
                <div className="ml-3 flex-shrink-0">
                  <StatusBadge state={t.state} />
                </div>
              </div>
              
              {isExpanded && (
                <div className="mt-1 ml-4" style={getIndentClass(t.level)}>
                  <TaskDetail ioData={t.ioData} />
                </div>
              )}
            </div>
          );
        })}
        {sortedTasks.length === 0 && (
          <div className="text-center text-slate-500 py-8">
            No tasks available. Waiting for SDK to initialize...
          </div>
        )}
      </div>
    </section>
  );
}

