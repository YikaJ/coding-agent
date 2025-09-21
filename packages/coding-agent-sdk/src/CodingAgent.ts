import z from "zod";
import { TaskRepository } from './core/Task.js';
import { StateManager } from './core/State.js';
import { PromptBuilder } from './core/PromptBuilder.js';
import { TaskExecutor, ValidationService } from './core/Executor.js';
import { ACTION_TYPE, ActionInput, TaskConfig } from './core/types.js';

/**
 * CodingAgent
 * 用法：const agent = new CodingAgent('agent_name')
 */
export class CodingAgent {
    public readonly name: string;
    private systemDescription: string = '';
    private executor: TaskExecutor;
    private taskRepository: TaskRepository;
    private promptBuilder: PromptBuilder;

    constructor(name: string) {
        this.name = name;
        
        // 创建核心组件
        this.taskRepository = new TaskRepository();
        const stateManager = new StateManager();
        this.promptBuilder = new PromptBuilder();
        const validationService = new ValidationService();
        
        this.executor = new TaskExecutor(
            stateManager,
            this.promptBuilder,
            validationService,
            this.taskRepository
        );
    }

    /**
     * 设置系统描述
     */
    setDesc(desc: string): this {
        this.systemDescription = desc;
        return this;
    }

    /**
     * 设置任务列表
     */
    setTaskList(taskConfigs: TaskConfig[]): this {
        this.taskRepository.saveAll(taskConfigs);
        return this;
    }

    /**
     * 构建系统描述文档
     */
    buildDesc(): string {
        const taskDescriptions = this.getTaskDescriptions();
        return this.promptBuilder.buildSystemDesc(this.systemDescription, taskDescriptions);
    }

    /**
     * 构建参数 Schema
     */
    buildParams(): Record<string, z.ZodTypeAny> {
        return {
            action: z.enum([
                ACTION_TYPE.EXECUTE_TASK, 
                ACTION_TYPE.GET_MEMORY, 
                ACTION_TYPE.VALIDATE_SUBMIT_RESULT, 
                ACTION_TYPE.GET_STATUS
            ]).describe(PromptBuilder.PARAM_DESCRIPTIONS.ACTION),
            
            task: z.string()
                .describe(PromptBuilder.PARAM_DESCRIPTIONS.TASK)
                .optional(),
                
            result: z.string()
                .describe(PromptBuilder.PARAM_DESCRIPTIONS.RESULT)
                .optional(),
        };
    }

    /**
     * 执行 Action
     */
    async execute(input: ActionInput): Promise<string> {
        try {
            let result: any;

            switch (input.action) {
                case ACTION_TYPE.EXECUTE_TASK:
                    result = await this.executor.executeTask(input.task);
                    break;
                    
                case ACTION_TYPE.VALIDATE_SUBMIT_RESULT:
                    if (!input.task || !input.result) {
                        throw new Error('Task and result are required for validation');
                    }
                    result = await this.executor.validateResult(input.task, input.result);
                    break;
                    
                case ACTION_TYPE.GET_STATUS:
                    result = this.executor.getStatus();
                    break;
                    
                default:
                    throw new Error(`Unknown action: ${input.action}`);
            }

            return JSON.stringify(result, null, 2);

        } catch (error) {
            const errorResult = {
                success: false,
                error: error instanceof Error ? error.message : String(error),
                action: input.action,
                timestamp: Date.now()
            };
            return JSON.stringify(errorResult, null, 2);
        }
    }

    /**
     * 获取任务描述列表
     */
    private getTaskDescriptions(): string {
        try {
            const tasks = this.taskRepository.findAll();
            return tasks.map(task => 
                `- ${task.key}: （${task.description}）`
            ).join('\n');
        } catch {
            return '- No tasks configured';
        }
    }

    /**
     * 获取任务统计信息（用于调试）
     */
    async getTaskStats(): Promise<{
        totalTasks: number;
        taskKeys: string[];
    }> {
        const tasks = this.taskRepository.findAll();
        return {
            totalTasks: tasks.length,
            taskKeys: tasks.map(t => t.key)
        };
    }
}