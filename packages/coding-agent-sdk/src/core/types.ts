import z from "zod";

// 基础类型定义
export enum TaskStateEnum {
    PENDING = 'pending',
    RUNNING = 'running',
    ACTION_EXECUTING = 'action_executing',  // Action 函数执行中
    WAITING_SUBMIT = 'waiting_submit',      // 等待用户通过 MCP 提交 result
    VALIDATING = 'validating',              // 正在校验用户提交的数据
    WAITING_APPROVAL = 'waiting_approval',  // 需要人工审批，等待确认
    COMPLETED = 'completed',
    FAILED = 'failed',
}

export enum ACTION_TYPE {
    EXECUTE_TASK = 'execute_task',
    GET_MEMORY = 'get_memory',
    SUBMIT_AND_NEXT = 'submit_and_next',
    GET_STATUS = 'get_status',
    RESUME_FROM_SNAPSHOT = 'resume_from_snapshot',  // 新增：从快照恢复
}

// 任务配置
export interface TaskConfig {
    key: string;
    desc: string | ((expectedParams: Record<string, any>) => string);
    inputParams?: z.ZodTypeAny;
    instruction?: string | ((expectedParams: Record<string, any>) => string);
    // @deprecated 请使用 instruction
    actionHit?: string | ((expectedParams: Record<string, any>) => string);  // 向后兼容，已废弃，请使用 instruction
    action?: (expectedParams: Record<string, any>) => Promise<any> | any;
    needApprove?: boolean;
    template?: string | ((expectedParams: Record<string, any>) => string);
    expected?: z.ZodTypeAny;
    tools?: string[];
    nextTask?: string | null | ((expectedParams: Record<string, any>) => string | null);  // 指定下一个任务，null 表示结束流程
    subTaskList?: TaskConfig[];  // 支持嵌套子任务，最大 5 层
    saveMemory?: 'file' | MemoryConfig;  // 保存记忆（支持字符串快捷方式或详细配置）
    useMemory?: string[] | ((expectedParams: Record<string, any>) => string[]);  // 召回指定任务的记忆
    enableSnapshot?: boolean;  // 是否启用快照，默认 true
}

// Action 输入
export interface ActionInput {
    action: ACTION_TYPE;
    task?: string;
    result?: string;
    processId?: string;  // 工作流进程 ID，用于快照管理
    [key: string]: any;
}

// 任务执行结果
export interface TaskResult {
    success: boolean;
    data?: any;
    error?: string;
    // 当前工作流进程 ID（可选，便于调用方关联日志/快照/Inspector）
    processId?: string;
}

// 验证结果
export interface ValidationResult {
    isValid: boolean;
    errors?: Array<{
        path: string;
        message: string;
    }>;
    data?: any;
}

// Memory 配置
export interface MemoryConfig {
    type: 'file' | 'database' | 'rag';
    [key: string]: any;  // 允许各种存储方式添加自定义参数
}

// Memory 内容结构
export interface MemoryContent {
    taskKey: string;
    description: string;
    executedAt: string;
    status: string;
    context: Record<string, any>;
    instruction: string;
    actionHit?: string;  // 向后兼容，已废弃，请使用 instruction
    template?: string;
    result: any;
    validationSchema?: any;
    prompt?: string;
}

// 快照配置
export interface SnapshotConfig {
    type: 'file' | 'database' | 'custom';
    [key: string]: any;
}

// 任务快照结构
export interface TaskSnapshot {
    processId: string;      // 工作流进程 ID
    timestamp: number;  // 快照创建时间
    currentTaskKey: string;  // 当前完成的任务
    toolName: string;  // 工具名称
    taskStates: Record<string, TaskStateEnum>;  // 简化：只存储状态
    taskResults: Record<string, any>;  // 所有已完成任务的结果
}

// 常量定义
export const MAX_NESTING_LEVEL = 5;  // 最大任务嵌套层级

// Inspector 事件类型
export enum InspectorEventType {
  SDK_INIT = 'sdk_init',  // SDK 初始化事件
  TASK_CHAIN_INIT = 'task_chain_init',  // 任务链路初始化事件
  TASK_STATE_CHANGE = 'task_state_change',
  LOG = 'log',
  TASK_EXECUTION_EVENT = 'task_execution_event',
  TASK_IO_DATA = 'task_io_data',  // 任务 Input/Output 数据事件
}

// Inspector 事件数据结构
export interface InspectorEvent {
  type: InspectorEventType;
  toolName: string;
  processId: string;
  timestamp: number;
  data: any;
}
