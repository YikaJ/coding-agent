import z from "zod";
import { TaskConfig } from './types.js';

/**
 * 任务类 - 简化版本，包含核心功能
 */
export class Task {
    public readonly key: string;
    public readonly description: string;
    public readonly config: TaskConfig;

    constructor(config: TaskConfig) {
        this.key = config.key;
        this.description = config.desc;
        this.config = config;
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

    getActionHit(): string {
        return this.config.actionHit || '';
    }

    getAction(): (() => Promise<any> | any) | null {
        return this.config.action || null;
    }

    getTemplate(): string {
        return this.config.template || '';
    }
}

/**
 * 任务仓库 - 简单的内存存储
 */
export class TaskRepository {
    private tasks: Map<string, Task> = new Map();
    private taskOrder: string[] = [];

    saveAll(taskConfigs: TaskConfig[]): void {
        this.tasks.clear();
        this.taskOrder = [];
        
        for (const config of taskConfigs) {
            const task = new Task(config);
            this.tasks.set(task.key, task);
            this.taskOrder.push(task.key);
        }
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

    getNextTask(currentTaskKey: string): Task | null {
        const currentIndex = this.taskOrder.indexOf(currentTaskKey);
        if (currentIndex >= 0 && currentIndex < this.taskOrder.length - 1) {
            const nextKey = this.taskOrder[currentIndex + 1];
            return this.tasks.get(nextKey) || null;
        }
        return null;
    }
}
