import { Task, TaskRepository } from './Task.js';
import { StateManager } from './State.js';
import { PromptBuilder } from './PromptBuilder.js';
import { TemplateProcessor } from './TemplateProcessor.js';
import { TaskStateEnum, ActionInput, TaskResult, ValidationResult } from './types.js';
import { zodToJsonSchema } from 'zod-to-json-schema';

/**
 * 验证服务
 */
export class ValidationService {
    validate(task: Task, result: unknown): ValidationResult {
        if (!task.isValidationRequired()) {
            return { isValid: true, data: result };
        }

        const schema = task.getValidationSchema()!;
        
        try {
            // 如果结果是字符串，尝试解析为 JSON
            let dataToValidate = result;
            if (typeof result === 'string') {
                try {
                    dataToValidate = JSON.parse(result);
                } catch (parseError) {
                    return {
                        isValid: false,
                        errors: [{
                            path: 'root',
                            message: `JSON parsing failed: ${parseError instanceof Error ? parseError.message : String(parseError)}`
                        }],
                        data: result
                    };
                }
            }

            const parseResult = schema.safeParse(dataToValidate);
            
            if (parseResult.success) {
                return { isValid: true, data: parseResult.data };
            } else {
                const errors = parseResult.error.issues.map(issue => ({
                    path: issue.path.join('.') || 'root',
                    message: issue.message
                }));

                return { isValid: false, errors, data: dataToValidate };
            }

        } catch (error) {
            return {
                isValid: false,
                errors: [{
                    path: 'root',
                    message: `Validation error: ${error instanceof Error ? error.message : String(error)}`
                }],
                data: result
            };
        }
    }
}

/**
 * 任务执行器 - 核心执行逻辑
 */
export class TaskExecutor {
    private templateProcessor: TemplateProcessor;
    private promptBuilder: PromptBuilder;

    constructor(
        private stateManager: StateManager,
        private validationService: ValidationService,
        private taskRepository: TaskRepository
    ) {
        this.templateProcessor = new TemplateProcessor(this.taskRepository);
        this.promptBuilder = new PromptBuilder(this.templateProcessor);
    }

    async executeTask(taskKey?: string): Promise<TaskResult> {
        try {
            // 获取任务
            const task = taskKey 
                ? this.taskRepository.findByKey(taskKey)
                : this.taskRepository.getFirstTask();
                
            if (!task) {
                throw new Error(taskKey ? `Task not found: ${taskKey}` : 'No tasks available');
            }

            // 更新状态
            this.stateManager.transitionTo(task.key, TaskStateEnum.RUNNING);

            // 构建提示词（无论是否有 action 函数都需要）
            const prompt = this.promptBuilder.build(task);

            // 构建基础结果结构（使用处理后的模板参数）
            const baseResult = {
                currentTask: task.key,
                desc: this.templateProcessor.processTemplate(task.description),
                template: this.templateProcessor.processTemplate(task.getTemplate()),
                needApprove: task.requiresApproval(),
                expected: task.getValidationSchema() ? this.schemaToJson(task.getValidationSchema()!) : undefined,
                prompt
            };

            // 检查是否有 action 函数
            const action = task.getAction();
            if (action) {
                try {
                    // 直接执行 action 函数
                    const actionResult = await action();
                    
                    // 如果任务不需要审批，直接标记为完成
                    if (!task.requiresApproval()) {
                        this.stateManager.transitionTo(task.key, TaskStateEnum.COMPLETED);
                    }
                    
                    // 返回包含 actionResult 的结果
                    return {
                        success: true,
                        data: {
                            ...baseResult,
                            actionResult: actionResult
                        }
                    };
                } catch (actionError) {
                    // action 执行失败
                    return {
                        success: false,
                        error: `Action execution failed: ${actionError instanceof Error ? actionError.message : String(actionError)}`
                    };
                }
            }

            // 如果没有 action 函数，按原有逻辑处理
            // 构建结果（使用处理后的 actionHit）
            const result: TaskResult = {
                success: true,
                data: {
                    ...baseResult,
                    actionHit: this.templateProcessor.processTemplate(task.getActionHit())
                }
            };

            return result;

        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    async validateResult(taskKey: string, result: string): Promise<any> {
        const task = this.taskRepository.findByKey(taskKey);
        if (!task) {
            throw new Error(`Task not found: ${taskKey}`);
        }

        const validationResult = this.validationService.validate(task, result);

        if (validationResult.isValid) {
            // 存储验证结果到任务仓库
            this.taskRepository.setTaskResult(taskKey, validationResult.data);
            
            // 如果不需要审批，直接标记为完成
            if (!task.requiresApproval()) {
                this.stateManager.transitionTo(taskKey, TaskStateEnum.COMPLETED);
            }

            // 获取下一个任务信息
            const nextTask = this.taskRepository.getNextTask(taskKey);
            
            return {
                ok: true,
                currentTask: taskKey,
                validation: validationResult,
                nextTask: nextTask ? { 
                    key: nextTask.key, 
                    desc: this.templateProcessor.processTemplate(nextTask.description) 
                } : null,
                needsApproval: task.requiresApproval()
            };
        } else {
            return {
                ok: false,
                currentTask: taskKey,
                validation: validationResult,
                errors: validationResult.errors
            };
        }
    }

    getStatus(): any {
        const allStates = this.stateManager.getAllStates();
        const statistics = this.stateManager.getStatistics();
        const tasks = this.taskRepository.findAll();

        const taskStates = tasks.map(task => {
            const state = allStates.get(task.key);
            return {
                taskKey: task.key,
                description: task.description,
                state: state ? {
                    taskKey: state.taskKey,
                    state: state.state,
                    metadata: state.metadata
                } : { state: 'PENDING', metadata: {} }
            };
        });

        return {
            statistics,
            tasks: taskStates,
            timestamp: Date.now()
        };
    }

    private schemaToJson(schema: any): any {
        try {
            return zodToJsonSchema(schema);
        } catch (error) {
            console.warn('Schema conversion failed:', error);
            return { type: 'object', description: 'Schema conversion not available' };
        }
    }

    /**
     * 获取模板处理器
     * @returns 模板处理器实例
     */
    getTemplateProcessor(): TemplateProcessor {
        return this.templateProcessor;
    }

    /**
     * 获取任务仓库
     * @returns 任务仓库实例
     */
    getTaskRepository(): TaskRepository {
        return this.taskRepository;
    }
}
