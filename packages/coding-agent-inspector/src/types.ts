import { InspectorEventType } from '@tencent/coding-agent-sdk';

/**
 * Inspector 事件类型（从 SDK 导入）
 */
export { InspectorEventType };

/**
 * Inspector 事件数据结构
 */
export interface InspectorEvent {
  type: InspectorEventType;
  toolName: string;
  processId: string;
  timestamp: number;
  data: any;
}

/**
 * 任务状态信息
 */
export interface TaskStateInfo {
  taskKey: string;
  description: string;
  state: 'pending' | 'running' | 'completed' | 'failed';
  metadata?: Record<string, any>;
}

/**
 * 存储的任务信息
 */
export interface StoredTaskInfo {
  toolName: string;
  processId: string;
  tasks: Map<string, TaskStateInfo>;
  logs: LogEntry[];
  events: ExecutionEvent[];
  lastUpdated: number;
}

/**
 * 日志条目
 */
export interface LogEntry {
  timestamp: number;
  tag: string;
  message: string;
  processId: string;
  toolName: string;
}

/**
 * 执行事件
 */
export interface ExecutionEvent {
  timestamp: number;
  event: 'task_started' | 'task_completed' | 'task_failed';
  taskKey: string;
  description?: string;
  error?: {
    message: string;
    stack?: string;
  };
  validation?: {
    isValid: boolean;
  };
  processId: string;
  toolName: string;
}

