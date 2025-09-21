// 简洁实用的导出

// 主要 Agent 类 - 用法：new CodingAgent(name)
export { CodingAgent } from './CodingAgent.js';

// 基础类型 - 用户可能需要的类型
export { 
    ACTION_TYPE, 
    TaskStateEnum,
    type TaskConfig,
    type ActionInput
} from './core/types.js';

// Core 能力 - 为未来扩展保留
export { Task, TaskRepository } from './core/Task.js';
export { TaskState, StateManager } from './core/State.js';
export { PromptBuilder } from './core/PromptBuilder.js';
export { TaskExecutor, ValidationService } from './core/Executor.js';