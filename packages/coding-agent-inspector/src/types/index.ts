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
export interface TaskIOData {
  input?: Record<string, any>;  // expectedParams
  actionResult?: any;
  expectedResult?: any;
}

export interface TaskStateInfo {
  taskKey: string;
  description: string;
  state: 'pending' | 'running' | 'action_executing' | 'waiting_submit' | 'validating' | 'waiting_approval' | 'completed' | 'failed';
  metadata?: Record<string, any>;
  level?: number;  // 任务层级
  parentKey?: string | null;  // 父任务 key
  ioData?: TaskIOData;  // Input/Output 数据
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
  connected?: boolean; // WebSocket 连接状态
  connectedAt?: number; // 连接时间戳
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

