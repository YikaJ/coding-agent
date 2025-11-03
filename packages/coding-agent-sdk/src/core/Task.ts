import z from "zod";
import { TaskConfig, TaskStateEnum, MAX_NESTING_LEVEL, TaskSnapshot, InspectorEventType } from './types.js';
import { InspectorClient } from './InspectorClient.js';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(utc);
dayjs.extend(timezone);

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
    public readonly parent: Task | null;
    public readonly level: number;
    private currentState: TaskState;
    private subTasks: Task[] = [];

    constructor(config: TaskConfig, parent: Task | null = null, initialState: TaskStateEnum = TaskStateEnum.PENDING) {
        this.key = config.key;
        this.config = config;
        this.parent = parent;
        this.level = parent ? parent.level + 1 : 0;
        
        // 检查嵌套深度
        if (this.level >= MAX_NESTING_LEVEL) {
            throw new Error(
                `Task nesting level exceeds maximum (${MAX_NESTING_LEVEL}). ` +
                `Task "${config.key}" is at level ${this.level + 1}.`
            );
        }
        
        this.currentState = new TaskState(initialState, {
            startedAt: initialState === TaskStateEnum.RUNNING ? Date.now() : undefined,
            level: this.level,
            parentKey: parent?.key
        });
        
        // 递归创建子任务
        if (config.subTaskList) {
            this.subTasks = config.subTaskList.map(
                subConfig => new Task(subConfig, this, initialState)
            );
        }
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

    getInstruction(expectedParams: Record<string, any>): string {
        // 优先使用新的 instruction 字段
        if (this.config.instruction !== undefined) {
            const instruction = this.config.instruction;
            if (typeof instruction === 'function') {
                return instruction(expectedParams);
            }
            return instruction || '';
        }
        
        // 向后兼容：如果没有 instruction，使用 actionHit
        if (this.config.actionHit !== undefined) {
            const actionHit = this.config.actionHit;
            if (typeof actionHit === 'function') {
                return actionHit(expectedParams);
            }
            return actionHit || '';
        }
        
        return '';
    }

    /**
     * @deprecated 请使用 getInstruction 方法
     */
    getActionHit(expectedParams: Record<string, any>): string {
        return this.getInstruction(expectedParams);
    }

    getAction(): ((expectedParams: Record<string, any>) => Promise<any> | any) | null {
        const hasAction = !!this.config.action;
        // 使用 console.error 输出到 stderr，确保日志可见
        console.error(`[Task.getAction] Task "${this.key}": hasAction=${hasAction}, actionType=${typeof this.config.action}`);
        return this.config.action || null;
    }

    executeAction(expectedParams: Record<string, any>): Promise<any> | any {
        const action = this.config.action;
        console.error(`[Task.executeAction] Task "${this.key}": starting execution, hasAction=${!!action}`);
        if (!action) {
            console.error(`[Task.executeAction] Task "${this.key}": no action configured, returning undefined`);
            return undefined;
        }
        
        console.error(`[Task.executeAction] Task "${this.key}": calling action function...`);
        const result = action(expectedParams);
        console.error(`[Task.executeAction] Task "${this.key}": action function returned, isPromise=${result instanceof Promise}`);
        return result;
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

    // 子任务相关方法
    getSubTasks(): Task[] {
        return this.subTasks;
    }

    hasSubTasks(): boolean {
        return this.subTasks.length > 0;
    }

    isRootTask(): boolean {
        return this.parent === null;
    }

    getSiblings(): Task[] {
        if (!this.parent) return [];
        return this.parent.getSubTasks();
    }

    getNextSibling(): Task | null {
        const siblings = this.getSiblings();
        const index = siblings.findIndex(t => t.key === this.key);
        if (index >= 0 && index < siblings.length - 1) {
            return siblings[index + 1];
        }
        return null;
    }

}

/**
 * 任务仓库 - 管理任务和任务结果，支持状态统计
 */
export class TaskRepository {
    private rootTasks: Task[] = [];
    private taskMap: Map<string, Task> = new Map();
    // 修改存储结构：存储完整的任务结果（包含 expected 和 action）
    private taskResults: Map<string, {
        expectedResult?: any;  // expected 验证后的结果
        actionResult?: any;    // action 执行的结果
    }> = new Map();
    private logger?: any; // Logger 类型，避免循环依赖

    setLogger(logger: any): void {
        this.logger = logger;
    }

    saveAll(taskConfigs: TaskConfig[]): void {
        this.rootTasks = [];
        this.taskMap.clear();
        
        this.log('info', `Starting to register tasks...`);
        this.log('info', `Root task configs count: ${taskConfigs.length}`);
        
        for (const config of taskConfigs) {
            const task = new Task(config, null);
            this.rootTasks.push(task);
            this.log('info', `Registering root task: "${task.key}"`);
            this.registerTaskRecursive(task);
        }
        
        this.log('info', `Registration complete. Total tasks registered: ${this.taskMap.size}`);
        this.log('info', `All registered task keys: ${Array.from(this.taskMap.keys()).join(', ')}`);
    }

    private registerTaskRecursive(task: Task): void {
        const parentInfo = task.parent 
            ? `parent="${task.parent.key}", level=${task.level}` 
            : 'root task, level=0';
        
        this.log('info', `Attempting to register task: "${task.key}" (${parentInfo})`);
        
        if (this.taskMap.has(task.key)) {
            const existingTask = this.taskMap.get(task.key)!;
            const existingParentInfo = existingTask.parent 
                ? `parent="${existingTask.parent.key}", level=${existingTask.level}` 
                : 'root task, level=0';
            
            this.log('error', `❌ DUPLICATE TASK KEY DETECTED!`);
            this.log('error', `Task key: "${task.key}"`);
            this.log('error', `First registration: ${existingParentInfo}`);
            this.log('error', `Second registration: ${parentInfo}`);
            this.log('error', `All registered task keys so far: ${Array.from(this.taskMap.keys()).join(', ')}`);
            
            throw new Error(
                `Duplicate task key "${task.key}". ` +
                `All task keys must be globally unique, including sub-tasks.\n` +
                `First registration: ${existingParentInfo}\n` +
                `Second registration: ${parentInfo}`
            );
        }
        
        this.taskMap.set(task.key, task);
        
        this.log('info', `✓ Successfully registered task: "${task.key}"`);
        
        const subTasks = task.getSubTasks();
        if (subTasks.length > 0) {
            this.log('info', `Task "${task.key}" has ${subTasks.length} sub-tasks: ${subTasks.map(t => t.key).join(', ')}`);
        }
        
        for (const subTask of task.getSubTasks()) {
            this.registerTaskRecursive(subTask);
        }
    }

    private log(level: 'info' | 'error', message: string): void {
        const prefixedMessage = `[TaskRepository] ${message}`;
        if (this.logger) {
            this.logger[level](prefixedMessage);
        } else {
            // 降级到 console.error（输出到 stderr）
            console.error(`[${dayjs().tz('Asia/Shanghai').toISOString()}] [${level.toUpperCase()}] ${prefixedMessage}`);
        }
    }

    // 状态管理方法
    transitionTaskTo(
        taskKey: string, 
        newState: TaskStateEnum,
        inspectorClient?: InspectorClient,
        processId?: string | null
    ): void {
        const task = this.taskMap.get(taskKey);
        if (task) {
            const oldState = task.getCurrentState().state;
            task.transitionTo(newState);
            
            // 发送状态变化事件
            if (inspectorClient && inspectorClient.isEnabled() && processId && oldState !== newState) {
                const expectedParams = this.getAllTaskResultsAsRecord();
                inspectorClient.sendEvent(
                    InspectorEventType.TASK_STATE_CHANGE,
                    processId,
                    {
                        taskKey,
                        oldState,
                        newState,
                        description: task.getDescription(expectedParams),
                        metadata: task.getStateMetadata(),
                        timestamp: Date.now(),
                    }
                ).catch(() => {
                    // 静默失败
                });
            }
            
            // 子任务失败，父任务也失败
            if (newState === TaskStateEnum.FAILED && task.parent) {
                this.transitionTaskTo(task.parent.key, TaskStateEnum.FAILED, inspectorClient, processId);
            }
        }
    }

    getTaskState(taskKey: string): TaskState | null {
        const task = this.taskMap.get(taskKey);
        return task ? task.getCurrentState() : null;
    }

    getAllTaskStates(): Map<string, TaskState> {
        const states = new Map<string, TaskState>();
        for (const [key, task] of this.taskMap) {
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
        byLevel?: Array<{ level: number; total: number; completed: number }>;
    } {
        const tasks = Array.from(this.taskMap.values());
        const byLevel = new Map<number, { total: number; completed: number }>();
        
        for (const task of tasks) {
            if (!byLevel.has(task.level)) {
                byLevel.set(task.level, { total: 0, completed: 0 });
            }
            const stats = byLevel.get(task.level)!;
            stats.total++;
            if (task.isCompleted()) stats.completed++;
        }
        
        return {
            total: tasks.length,
            pending: tasks.filter(t => t.isPending()).length,
            running: tasks.filter(t => t.isRunning()).length,
            completed: tasks.filter(t => t.isCompleted()).length,
            failed: tasks.filter(t => t.isFailed()).length,
            byLevel: Array.from(byLevel.entries()).map(([level, stats]) => ({
                level,
                ...stats
            }))
        };
    }

    findByKey(key: string): Task | null {
        return this.taskMap.get(key) || null;
    }

    findAll(): Task[] {
        return Array.from(this.taskMap.values());
    }

    getFirstTask(): Task | null {
        return this.rootTasks[0] || null;
    }

    getNextTask(currentTaskKey: string, expectedParams?: Record<string, any>): Task | null {
        const currentTask = this.findByKey(currentTaskKey);
        if (!currentTask) return null;
        
        // 1. 如果当前任务有子任务，进入第一个子任务
        if (currentTask.hasSubTasks()) {
            return currentTask.getSubTasks()[0];
        }
        
        // 2. 如果配置了 nextTask
        if (currentTask.config.nextTask !== undefined) {
            const nextTaskKey = typeof currentTask.config.nextTask === 'function'
                ? currentTask.config.nextTask(expectedParams || {})
                : currentTask.config.nextTask;
            
            if (nextTaskKey === null) return null;
            
            const targetTask = this.findByKey(nextTaskKey);
            if (targetTask) {
                // 验证作用域
                if (!this.isValidNextTaskScope(currentTask, targetTask)) {
                    throw new Error(
                        `Invalid nextTask: "${currentTask.key}" cannot jump to "${targetTask.key}". ` +
                        `nextTask can only jump to sibling tasks or root tasks.`
                    );
                }
                return targetTask;
            }
        }
        
        // 3. 检查下一个兄弟任务
        const nextSibling = currentTask.getNextSibling();
        if (nextSibling) {
            return nextSibling;
        }
        
        // 4. 向上递归到父任务的下一个任务
        if (currentTask.parent) {
            return this.getNextTaskAfterParent(currentTask.parent, expectedParams);
        }
        
        // 5. 检查下一个根任务
        const rootIndex = this.rootTasks.findIndex(t => t.key === currentTask.key);
        if (rootIndex >= 0 && rootIndex < this.rootTasks.length - 1) {
            return this.rootTasks[rootIndex + 1];
        }
        
        return null;
    }
    
    private getNextTaskAfterParent(parentTask: Task, expectedParams?: Record<string, any>): Task | null {
        // 检查父任务的 nextTask
        if (parentTask.config.nextTask !== undefined) {
            const nextTaskKey = typeof parentTask.config.nextTask === 'function'
                ? parentTask.config.nextTask(expectedParams || {})
                : parentTask.config.nextTask;
            
            if (nextTaskKey === null) return null;
            
            const targetTask = this.findByKey(nextTaskKey);
            if (targetTask) return targetTask;
        }
        
        // 检查父任务的下一个兄弟
        const nextSibling = parentTask.getNextSibling();
        if (nextSibling) {
            return nextSibling;
        }
        
        // 继续向上递归
        if (parentTask.parent) {
            return this.getNextTaskAfterParent(parentTask.parent, expectedParams);
        }
        
        // 父任务是根任务，检查下一个根任务
        const rootIndex = this.rootTasks.findIndex(t => t.key === parentTask.key);
        if (rootIndex >= 0 && rootIndex < this.rootTasks.length - 1) {
            return this.rootTasks[rootIndex + 1];
        }
        
        return null;
    }
    
    private isValidNextTaskScope(fromTask: Task, toTask: Task): boolean {
        // 可以跳到根任务
        if (toTask.isRootTask()) {
            return true;
        }
        
        // 可以跳到同层任务（相同父任务）
        if (fromTask.parent === toTask.parent) {
            return true;
        }
        
        return false;
    }

    // 任务结果管理
    // 修改 setTaskResult 方法，支持分别设置 expected 和 action 结果
    setTaskResult(taskKey: string, data: any, type: 'expected' | 'action' = 'expected'): void {
        const existing = this.taskResults.get(taskKey) || {};
        if (type === 'expected') {
            existing.expectedResult = data;
        } else {
            existing.actionResult = data;
        }
        this.taskResults.set(taskKey, existing);
    }

    // 修改 getTaskResult 方法，返回完整结果或仅 expected 结果（向后兼容）
    getTaskResult(taskKey: string): any {
        const result = this.taskResults.get(taskKey);
        // 向后兼容：如果只有 expectedResult，直接返回
        if (result && !result.actionResult) {
            return result.expectedResult;
        }
        return result;
    }

    // 新增：获取任务的 expected 结果
    getTaskExpectedResult(taskKey: string): any {
        return this.taskResults.get(taskKey)?.expectedResult;
    }

    // 新增：获取任务的 action 结果
    getTaskActionResult(taskKey: string): any {
        return this.taskResults.get(taskKey)?.actionResult;
    }

    hasTaskResult(taskKey: string): boolean {
        return this.taskResults.has(taskKey);
    }

    getAllTaskResults(): Map<string, any> {
        return new Map(this.taskResults);
    }

    // 修改 getAllTaskResultsAsRecord，保持向后兼容
    getAllTaskResultsAsRecord(): Record<string, any> {
        const record: Record<string, any> = {};
        this.taskResults.forEach((taskResult, taskKey) => {
            // 向后兼容：优先返回 expectedResult，如果没有则返回完整对象
            if (taskResult.expectedResult !== undefined && taskResult.actionResult === undefined) {
                record[taskKey] = taskResult.expectedResult;
            } else if (taskResult.expectedResult !== undefined) {
                // 如果两者都有，返回 expectedResult（保持现有行为）
                record[taskKey] = taskResult.expectedResult;
            } else {
                record[taskKey] = taskResult;
            }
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

    // 新增快照相关方法
    createSnapshot(processId: string, currentTaskKey: string, toolName: string): TaskSnapshot {
        // 1. 过滤 taskStates: 只保留非 PENDING 状态
        const taskStates: Record<string, TaskStateEnum> = {};
        for (const [key, task] of this.taskMap) {
            const state = task.getCurrentState().state;
            if (state !== TaskStateEnum.PENDING) {
                taskStates[key] = state;
            }
        }

        // 2. 过滤 taskResults: 只保留有内容的结果
        const filteredResults: Record<string, any> = {};
        for (const [key, result] of this.taskResults) {
            if (result.expectedResult !== undefined || result.actionResult !== undefined) {
                filteredResults[key] = result;
            }
        }

        return {
            processId,
            timestamp: Date.now(),
            currentTaskKey,
            toolName,
            taskStates,
            taskResults: filteredResults
        };
    }

    // 从快照恢复状态
    restoreFromSnapshot(snapshot: TaskSnapshot): void {
        // 恢复任务状态
        for (const [taskKey, state] of Object.entries(snapshot.taskStates)) {
            const task = this.taskMap.get(taskKey);
            if (task) {
                task.transitionTo(state);
            }
        }

        // 恢复任务结果（包含 expected 和 action）
        this.taskResults.clear();
        for (const [key, value] of Object.entries(snapshot.taskResults)) {
            this.taskResults.set(key, value);
        }
    }
}
