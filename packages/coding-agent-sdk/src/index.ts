// 导出

// 主要 Agent 类 - 用法：new CodingAgent(name)
export { CodingAgent } from './CodingAgent.js';

// 基础类型 - 用户可能需要的类型
export { 
    ACTION_TYPE, 
    TaskStateEnum,
    MAX_NESTING_LEVEL,
    InspectorEventType,
    type TaskConfig,
    type ActionInput,
    type MemoryContent,
    type MemoryConfig,
    type InspectorEvent
} from './core/types.js';

// Core 能力 - 为未来扩展保留
export { Task, TaskRepository, TaskState } from './core/Task.js';
export { PromptBuilder } from './core/PromptBuilder.js';
export { TaskExecutor, ValidationService } from './core/Executor.js';
export { MemoryService } from './core/MemoryService.js';