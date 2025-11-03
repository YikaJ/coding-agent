import { useState } from 'react';
import type { TaskIOData } from '../types';

interface TaskDetailProps {
  ioData?: TaskIOData;
}

export function TaskDetail({ ioData }: TaskDetailProps) {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  // 调试日志：输出收到的 ioData
  console.log('[TaskDetail] 🎨 Received ioData:', ioData);
  if (ioData) {
    console.log('[TaskDetail]   - Has input:', !!ioData.input);
    console.log('[TaskDetail]   - Has actionResult:', !!ioData.actionResult);
    console.log('[TaskDetail]   - Has expectedResult:', !!ioData.expectedResult);
    if (ioData.expectedResult) {
      console.log('[TaskDetail]   - expectedResult keys:', Object.keys(ioData.expectedResult).join(', '));
    }
  }

  // 只显示 expectedResult（已校验的参数）
  if (!ioData || !ioData.expectedResult) {
    return (
      <div className="text-slate-500 text-sm p-4 bg-slate-800/30 rounded">
        <p>No validated parameters yet.</p>
        <p className="text-xs mt-2">💡 This section shows the validated output after task completion.</p>
        <p className="text-xs mt-1 text-slate-600">Check Logs for MCP request/response and execution details.</p>
      </div>
    );
  }


  return (
    <div className="space-y-4 p-4 bg-slate-800/30 rounded">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-medium text-emerald-400">✓ Validated Parameters (expectedResult)</h4>
            <p className="text-xs text-slate-500 mt-0.5">Task completed and validated successfully</p>
          </div>
          <button
            onClick={() => {
              const jsonString = JSON.stringify(ioData.expectedResult, null, 2);
              navigator.clipboard.writeText(jsonString);
              setCopiedSection('expectedResult');
              setTimeout(() => setCopiedSection(null), 2000);
            }}
            className="text-xs px-2 py-1 bg-slate-700 hover:bg-slate-600 rounded text-slate-300 transition-colors"
          >
            {copiedSection === 'expectedResult' ? '✓ Copied' : 'Copy'}
          </button>
        </div>
        <pre className="bg-slate-900/50 p-3 rounded text-xs text-slate-300 overflow-x-auto border border-emerald-900/30">
          {JSON.stringify(ioData.expectedResult, null, 2)}
        </pre>
      </div>
    </div>
  );
}

