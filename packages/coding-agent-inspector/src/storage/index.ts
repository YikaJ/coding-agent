import { StoredTaskInfo, TaskStateInfo, LogEntry, ExecutionEvent, InspectorEvent, InspectorEventType } from '../types/index.js';

/**
 * 数据存储 - 内存存储所有监控数据
 */
export class Storage {
  private data: Map<string, StoredTaskInfo> = new Map();

  /**
   * 获取或创建任务信息
   */
  private getOrCreateTaskInfo(toolName: string, processId: string): StoredTaskInfo {
    const key = `${toolName}_${processId}`;
    if (!this.data.has(key)) {
      this.data.set(key, {
        toolName,
        processId,
        tasks: new Map(),
        logs: [],
        events: [],
        lastUpdated: Date.now(),
        connected: false,
      });
    }
    return this.data.get(key)!;
  }

  /**
   * 处理事件
   */
  handleEvent(event: InspectorEvent): void {
    const taskInfo = this.getOrCreateTaskInfo(event.toolName, event.processId);
    taskInfo.lastUpdated = Date.now();
    taskInfo.connected = true; // 收到事件说明连接正常

    switch (event.type) {
      case InspectorEventType.SDK_INIT:
        this.handleSdkInit(taskInfo, event);
        break;
      case InspectorEventType.TASK_CHAIN_INIT:
        this.handleTaskChainInit(taskInfo, event);
        break;
      case InspectorEventType.TASK_STATE_CHANGE:
        this.handleTaskStateChange(taskInfo, event);
        break;
      case InspectorEventType.LOG:
        this.handleLog(taskInfo, event);
        break;
      case InspectorEventType.TASK_EXECUTION_EVENT:
        this.handleExecutionEvent(taskInfo, event);
        break;
    }
  }

  /**
   * 更新连接状态
   * 断开连接时立即删除（最小可用原则）
   */
  updateConnectionStatus(toolName: string, processId: string, connected: boolean): void {
    const key = `${toolName}_${processId}`;
    const taskInfo = this.data.get(key);
    if (taskInfo) {
      if (connected) {
        taskInfo.connected = connected;
      } else {
        // 断开连接立即删除，不保留历史
        console.log(`[Storage] Removing disconnected instance: ${key}`);
        this.data.delete(key);
      }
    }
  }

  /**
   * 处理 SDK 初始化事件
   */
  private handleSdkInit(taskInfo: StoredTaskInfo, event: InspectorEvent): void {
    // 记录连接时间
    taskInfo.connectedAt = event.data.timestamp || event.timestamp;
    console.log(`SDK initialized: ${event.toolName} (processId: ${event.processId})`);
  }

  /**
   * 处理任务链路初始化事件
   */
  private handleTaskChainInit(taskInfo: StoredTaskInfo, event: InspectorEvent): void {
    const { tasks = [], totalCount = 0 } = event.data;
    
    console.log(`Task chain initialized: ${totalCount} tasks for ${event.toolName} (processId: ${event.processId})`);
    
    // 初始化所有任务为 pending 状态
    for (const task of tasks) {
      const taskState: TaskStateInfo = {
        taskKey: task.key,
        description: task.description,
        state: task.state || 'pending',
        level: task.level,
        parentKey: task.parentKey,
        metadata: {},
      };
      taskInfo.tasks.set(task.key, taskState);
    }
  }

  /**
   * 处理任务状态变化
   */
  private handleTaskStateChange(taskInfo: StoredTaskInfo, event: InspectorEvent): void {
    const { taskKey, newState, description, metadata } = event.data;
    
    const taskState: TaskStateInfo = {
      taskKey,
      description: description || taskKey,
      state: newState,
      metadata: metadata || {},
    };

    taskInfo.tasks.set(taskKey, taskState);
  }

  /**
   * 处理日志
   */
  private handleLog(taskInfo: StoredTaskInfo, event: InspectorEvent): void {
    const { tag, message, timestamp } = event.data;
    
    const logEntry: LogEntry = {
      timestamp: timestamp || event.timestamp,
      tag,
      message,
      processId: event.processId,
      toolName: event.toolName,
    };

    taskInfo.logs.push(logEntry);
    
    // 限制日志数量，保留最近 1000 条
    if (taskInfo.logs.length > 1000) {
      taskInfo.logs = taskInfo.logs.slice(-1000);
    }
  }

  /**
   * 处理执行事件
   */
  private handleExecutionEvent(taskInfo: StoredTaskInfo, event: InspectorEvent): void {
    const { event: eventType, taskKey, description, error, validation, timestamp } = event.data;
    
    const executionEvent: ExecutionEvent = {
      timestamp: timestamp || event.timestamp,
      event: eventType,
      taskKey,
      description,
      error,
      validation,
      processId: event.processId,
      toolName: event.toolName,
    };

    taskInfo.events.push(executionEvent);
    
    // 限制事件数量，保留最近 500 条
    if (taskInfo.events.length > 500) {
      taskInfo.events = taskInfo.events.slice(-500);
    }
  }

  /**
   * 获取所有任务信息
   */
  getAllTaskInfo(): StoredTaskInfo[] {
    return Array.from(this.data.values());
  }

  /**
   * 获取指定工具和进程的任务信息
   */
  getTaskInfo(toolName: string, processId: string): StoredTaskInfo | undefined {
    const key = `${toolName}_${processId}`;
    return this.data.get(key);
  }

  /**
   * 清理过期的任务信息
   * - 超过 1 小时未更新的实例（兜底清理）
   */
  cleanup(): void {
    const now = Date.now();
    const oneHourAgo = now - 60 * 60 * 1000;
    
    for (const [key, info] of this.data.entries()) {
      // 清理：超过 1 小时未更新（兜底）
      if (info.lastUpdated < oneHourAgo) {
        console.log(`[Storage] Cleanup: Removing stale instance ${key}`);
        this.data.delete(key);
      }
    }
  }
}

