export type TaskState = 'pending' | 'running' | 'completed' | 'failed';

export interface TaskInfo {
  taskKey: string;
  description: string;
  state: TaskState;
  metadata?: Record<string, any>;
  level?: number;  // 任务层级
  parentKey?: string | null;  // 父任务 key
}

export interface LogEntry {
  timestamp: number;
  tag: string;
  message: string;
}

export interface ExecEvent {
  timestamp: number;
  event: 'task_started' | 'task_completed' | 'task_failed';
  taskKey: string;
  description?: string;
}

export interface Snapshot {
  toolName: string;
  processId: string;
  tasks: TaskInfo[];
  logs: LogEntry[];
  events: ExecEvent[];
  connected?: boolean; // MCP ↔ Server 连接状态
  connectedAt?: number; // 连接时间戳
}

