import z from "zod";
import { TaskConfig, TaskStateEnum } from './types.js';

/**
 * 任务状态值对象
 */
export class TaskState {
    constructor(
        public readonly state: TaskStateEnum,
        public readonly metadata: Record<string, any> = {}
    ) {}

    transition(newState: TaskStateEnum): TaskState {
        return new TaskState(newState, {
            ...this.metadata,
            updatedAt: Date.now()
        });
    }

    isCompleted(): boolean {
        return this.state === TaskStateEnum.COMPLETED;
    }

    isRunning(): boolean {
        return this.state === TaskStateEnum.RUNNING;
    }

    isPending(): boolean {
        return this.state === TaskStateEnum.PENDING;
    }

    isFailed(): boolean {
        return this.state === TaskStateEnum.FAILED;
    }
}

/**
 * 任务聚合根 - 包含状态管理
 */
export class Task {
    public readonly key: string;
    public readonly config: TaskConfig;
    private currentState: TaskState;

    constructor(config: TaskConfig, initialState: TaskStateEnum = TaskStateEnum.PENDING) {
        this.key = config.key;
        this.config = config;
        this.currentState = new TaskState(initialState, {
            startedAt: initialState === TaskStateEnum.RUNNING ? Date.now() : undefined
        });
    }

    isValidationRequired(): boolean {
        return !!this.config.expected;
    }

    requiresApproval(): boolean {
        return !!this.config.needApprove;
    }

    hasTemplate(): boolean {
        return !!this.config.template;
    }

    getValidationSchema(): z.ZodTypeAny | null {
        return this.config.expected || null;
    }

    getActionHit(expectedParams: Record<string, any>): string {
        const actionHit = this.config.actionHit;
        if (typeof actionHit === 'function') {
            return actionHit(expectedParams);
        }
        return actionHit || '';
    }

    getAction(): ((expectedParams: Record<string, any>) => Promise<any> | any) | null {
        return this.config.action || null;
    }

    executeAction(expectedParams: Record<string, any>): Promise<any> | any {
        const action = this.config.action;
        if (!action) {
            return undefined;
        }
        
        return action(expectedParams);
    }

    getTemplate(expectedParams: Record<string, any>): string {
        const template = this.config.template;
        if (typeof template === 'function') {
            return template(expectedParams);
        }
        return template || '';
    }

    getDescription(expectedParams: Record<string, any>): string {
        const desc = this.config.desc;
        if (typeof desc === 'function') {
            return desc(expectedParams);
        }
        return desc;
    }

    getUseMemory(expectedParams: Record<string, any>): string[] {
        const useMemory = this.config.useMemory;
        if (!useMemory) return [];
        if (typeof useMemory === 'function') {
            return useMemory(expectedParams);
        }
        return useMemory;
    }

    shouldSaveMemory(): boolean {
        return !!this.config.saveMemory;
    }

    getMemoryType(): 'file' | 'database' | 'rag' | undefined {
        const saveMemory = this.config.saveMemory;
        if (!saveMemory) return undefined;
        
        // 支持字符串快捷方式和对象配置
        if (typeof saveMemory === 'string') {
            return saveMemory as 'file' | 'database' | 'rag';
        }
        return saveMemory.type;
    }

    getMemoryConfig(): any {
        const saveMemory = this.config.saveMemory;
        if (!saveMemory) return undefined;
        
        // 如果是对象配置，返回完整配置
        if (typeof saveMemory === 'object') {
            return saveMemory;
        }
        
        // 如果是字符串，返回简单配置
        return { type: saveMemory };
    }

    // 状态管理方法
    getCurrentState(): TaskState {
        return this.currentState;
    }

    transitionTo(newState: TaskStateEnum): void {
        this.currentState = this.currentState.transition(newState);
    }

    isCompleted(): boolean {
        return this.currentState.isCompleted();
    }

    isRunning(): boolean {
        return this.currentState.isRunning();
    }

    isPending(): boolean {
        return this.currentState.isPending();
    }

    isFailed(): boolean {
        return this.currentState.isFailed();
    }

    getStateMetadata(): Record<string, any> {
        return this.currentState.metadata;
    }

}

/**
 * 任务仓库 - 管理任务和任务结果，支持状态统计
 */
export class TaskRepository {
    private tasks: Map<string, Task> = new Map();
    private taskOrder: string[] = [];
    private taskResults: Map<string, any> = new Map();

    saveAll(taskConfigs: TaskConfig[]): void {
        this.tasks.clear();
        this.taskOrder = [];
        
        for (const config of taskConfigs) {
            const task = new Task(config);
            this.tasks.set(task.key, task);
            this.taskOrder.push(task.key);
        }
    }

    // 状态管理方法
    transitionTaskTo(taskKey: string, newState: TaskStateEnum): void {
        const task = this.tasks.get(taskKey);
        if (task) {
            task.transitionTo(newState);
        }
    }

    getTaskState(taskKey: string): TaskState | null {
        const task = this.tasks.get(taskKey);
        return task ? task.getCurrentState() : null;
    }

    getAllTaskStates(): Map<string, TaskState> {
        const states = new Map<string, TaskState>();
        for (const [key, task] of this.tasks) {
            states.set(key, task.getCurrentState());
        }
        return states;
    }

    getStatistics(): {
        total: number;
        pending: number;
        running: number;
        completed: number;
        failed: number;
    } {
        const tasks = Array.from(this.tasks.values());
        
        return {
            total: tasks.length,
            pending: tasks.filter(t => t.isPending()).length,
            running: tasks.filter(t => t.isRunning()).length,
            completed: tasks.filter(t => t.isCompleted()).length,
            failed: tasks.filter(t => t.isFailed()).length
        };
    }

    findByKey(key: string): Task | null {
        return this.tasks.get(key) || null;
    }

    findAll(): Task[] {
        return this.taskOrder.map(key => this.tasks.get(key)!);
    }

    getFirstTask(): Task | null {
        if (this.taskOrder.length === 0) return null;
        return this.tasks.get(this.taskOrder[0]) || null;
    }

    getNextTask(currentTaskKey: string, expectedParams?: Record<string, any>): Task | null {
        const currentTask = this.tasks.get(currentTaskKey);
        
        // 1. 优先检查开发者配置的 nextTask
        if (currentTask?.config.nextTask !== undefined) {
            const nextTaskKey = typeof currentTask.config.nextTask === 'function'
                ? currentTask.config.nextTask(expectedParams || {})
                : currentTask.config.nextTask;
            
            // 返回 null 表示流程结束
            if (nextTaskKey === null) return null;
            
            // 返回指定的任务
            return this.tasks.get(nextTaskKey) || null;
        }
        
        // 2. 没有配置 nextTask，使用默认的顺序逻辑（向后兼容）
        const currentIndex = this.taskOrder.indexOf(currentTaskKey);
        if (currentIndex >= 0 && currentIndex < this.taskOrder.length - 1) {
            const nextKey = this.taskOrder[currentIndex + 1];
            return this.tasks.get(nextKey) || null;
        }
        
        return null;
    }

    // 任务结果管理
    setTaskResult(taskKey: string, data: any): void {
        this.taskResults.set(taskKey, data);
    }

    getTaskResult(taskKey: string): any {
        return this.taskResults.get(taskKey);
    }

    hasTaskResult(taskKey: string): boolean {
        return this.taskResults.has(taskKey);
    }

    getAllTaskResults(): Map<string, any> {
        return new Map(this.taskResults);
    }

    getAllTaskResultsAsRecord(): Record<string, any> {
        const record: Record<string, any> = {};
        this.taskResults.forEach((taskResult, taskKey) => {
            // 直接以 taskKey 作为 namespace，保持原始结构
            record[taskKey] = taskResult;
        });
        return record;
    }

    clearTaskResults(): void {
        this.taskResults.clear();
    }

    // 嵌套属性访问
    getNestedProperty(taskKey: string, propertyPath: string): any {
        const taskData = this.getTaskResult(taskKey);
        if (!taskData) {
            return undefined;
        }

        return this.getNestedValue(taskData, propertyPath);
    }

    private getNestedValue(obj: any, path: string): any {
        if (!obj || typeof obj !== 'object') {
            return undefined;
        }

        const keys = path.split('.');
        let current = obj;

        for (const key of keys) {
            if (current === null || current === undefined || typeof current !== 'object') {
                return undefined;
            }
            current = current[key];
        }

        return current;
    }
}
