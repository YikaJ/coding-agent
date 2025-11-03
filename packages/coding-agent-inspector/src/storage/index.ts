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
      case InspectorEventType.TASK_IO_DATA:
        this.handleTaskIOData(taskInfo, event);
        break;
      default:
        console.log(`Unknown event type: ${event.type}`);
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
    
    console.log(`[Storage] 🔄 TASK_STATE_CHANGE for ${taskKey}: ${newState}`);
    
    // 获取现有任务，保留 ioData、level、parentKey 等字段
    const existingTask = taskInfo.tasks.get(taskKey);
    
    if (existingTask?.ioData) {
      console.log(`[Storage]   - ⚠️ Existing task has ioData with keys: ${Object.keys(existingTask.ioData).join(', ')}`);
    } else {
      console.log(`[Storage]   - ℹ️ Existing task has NO ioData`);
    }
    
    const taskState: TaskStateInfo = {
      taskKey,
      description: description || existingTask?.description || taskKey,
      state: newState,
      metadata: metadata || {},
      // 保留现有的字段
      level: existingTask?.level,
      parentKey: existingTask?.parentKey,
      ioData: existingTask?.ioData,  // 关键：保留 ioData
    };

    taskInfo.tasks.set(taskKey, taskState);
    
    if (taskState.ioData) {
      console.log(`[Storage]   - ✅ After update, task STILL has ioData with keys: ${Object.keys(taskState.ioData).join(', ')}`);
    } else {
      console.log(`[Storage]   - ❌ After update, task LOST ioData!`);
    }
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
   * 处理任务 Input/Output 数据
   */
  private handleTaskIOData(taskInfo: StoredTaskInfo, event: InspectorEvent): void {
    const { taskKey, input, actionResult, expectedResult } = event.data;
    
    console.log(`[Storage] 📥 TASK_IO_DATA received for ${taskKey}`);
    console.log(`[Storage]   - hasInput: ${!!input}`);
    console.log(`[Storage]   - hasActionResult: ${!!actionResult}`);
    console.log(`[Storage]   - hasExpectedResult: ${!!expectedResult}`);
    if (expectedResult) {
      console.log(`[Storage]   - expectedResult keys: ${Object.keys(expectedResult).join(', ')}`);
    }
    
    // 查找对应的任务
    const task = taskInfo.tasks.get(taskKey);
    if (!task) {
      console.log(`[Storage] ❌ Task not found: ${taskKey}, cannot store IO data`);
      return;
    }
    
    console.log(`[Storage]   - task.ioData before: ${task.ioData ? 'exists' : 'null'}`);
    
    // 初始化 ioData 如果不存在
    if (!task.ioData) {
      task.ioData = {};
    }
    
    // 更新 IO 数据
    if (input !== undefined) {
      task.ioData.input = input;
      console.log(`[Storage]   - ✓ Stored input`);
    }
    if (actionResult !== undefined) {
      task.ioData.actionResult = actionResult;
      console.log(`[Storage]   - ✓ Stored actionResult`);
    }
    if (expectedResult !== undefined) {
      task.ioData.expectedResult = expectedResult;
      console.log(`[Storage]   - ✓ Stored expectedResult with keys: ${Object.keys(expectedResult).join(', ')}`);
    }
    
    console.log(`[Storage] ✅ Task IO data updated for ${taskKey}, ioData now has: ${Object.keys(task.ioData).join(', ')}`);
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

