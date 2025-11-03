import z from "zod";
// 先导入 utils 以初始化 dayjs 插件
import { generateProcessId, formatTimestamp } from './core/utils.js';
import dayjs from 'dayjs';

import { TaskRepository } from './core/Task.js';
import { PromptBuilder } from './core/PromptBuilder.js';
import { TaskExecutor, ValidationService } from './core/Executor.js';
import { ACTION_TYPE, ActionInput, TaskConfig, InspectorEventType } from './core/types.js';
import { Logger } from './core/Logger.js';
import { InspectorClient } from './core/InspectorClient.js';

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
    private currentProcessId: string | null = null;
    private logger: Logger;
    private inspectorClient: InspectorClient;

    constructor(name: string, options?: { logDir?: string; memoryDir?: string; snapshotDir?: string }) {
        this.name = name;
        
        // 创建核心组件
        this.taskRepository = new TaskRepository();
        this.promptBuilder = new PromptBuilder();
        const validationService = new ValidationService();
        
        // Logger 会自动写入日志
        this.logger = new Logger(this.name, options?.logDir);
        
        // 创建 InspectorClient（如果环境变量启用），传入 logger 用于记录连接状态
        this.inspectorClient = new InspectorClient(this.name, this.logger);
        
        // 将 InspectorClient 传递给 Logger
        this.logger.setInspectorClient(this.inspectorClient);
        
        // 将 logger 传递给 TaskRepository
        this.taskRepository.setLogger(this.logger);
        
        this.executor = new TaskExecutor(
            validationService,
            this.taskRepository,
            this.logger,
            this.name,
            options?.memoryDir,
            options?.snapshotDir,
            this.inspectorClient
        );
        
        // 立即生成 processId，确保日志文件名正确
        this.currentProcessId = generateProcessId();
        this.logger.setProcessId(this.currentProcessId);
        
        // 发送 SDK 初始化事件到 Inspector
        this.inspectorClient.sendInitEvent(this.currentProcessId).catch(() => {
            // 静默失败，不影响业务
        });
        
        // 启动日志
        this.logger.info(`CodingAgent "${name}" initialized`);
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
        try {
            this.taskRepository.saveAll(taskConfigs);
            
            // 发送任务链路初始化事件到 Inspector
            if (this.currentProcessId && this.inspectorClient.isEnabled()) {
                const allTasks = this.taskRepository.findAll();
                const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
                
                const taskChain = allTasks.map(task => ({
                    key: task.key,
                    description: task.getDescription(expectedParams),
                    parentKey: task.parent?.key || null,
                    level: task.level,
                    state: task.getCurrentState().state,
                }));
                
                this.inspectorClient.sendEvent(
                    InspectorEventType.TASK_CHAIN_INIT,
                    this.currentProcessId,
                    {
                        tasks: taskChain,
                        totalCount: allTasks.length,
                    }
                ).catch(() => {
                    // 静默失败，不影响业务
                });
            }
            
            return this;
        } catch (error) {
            // 记录错误并重新抛出
            this.logger.error(`Failed to set task list: ${error instanceof Error ? error.message : String(error)}`);
            throw error;
        }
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
                ACTION_TYPE.SUBMIT_AND_NEXT, 
                ACTION_TYPE.GET_STATUS,
                ACTION_TYPE.RESUME_FROM_SNAPSHOT  // 新增
            ]).describe(PromptBuilder.PARAM_DESCRIPTIONS.ACTION),
            
            task: z.string()
                .describe(PromptBuilder.PARAM_DESCRIPTIONS.TASK)
                .optional(),
                
            result: z.string()
                .describe(PromptBuilder.PARAM_DESCRIPTIONS.RESULT)
                .optional(),
            
            processId: z.string()
                .describe('工作流进程 ID，用于快照管理')
                .optional(),
        };
    }

    /**
     * 执行 Action
     */
    async execute(input: ActionInput): Promise<string> {
        try {
            // 记录 MCP 调用入参
            await this.logger.log(`[MCP Request] ${JSON.stringify(input, null, 2)}`);
            
            // processId 已在构造函数中生成，这里只需要记录
            await this.logger.sdkLog(`Executing action: ${input.action}, currentProcessId: ${this.currentProcessId}`);

            let result: any;

            switch (input.action) {
                case ACTION_TYPE.EXECUTE_TASK:
                    result = await this.executor.executeTask(input.task, this.currentProcessId);
                    break;
                    
                case ACTION_TYPE.SUBMIT_AND_NEXT:
                    if (!input.task || !input.result) {
                        throw new Error('Task and result are required for submit and next');
                    }
                    await this.logger.sdkLog(`Submitting and getting next for task: ${input.task} with processId: ${this.currentProcessId}`);
                    result = await this.executor.validateResult(input.task, input.result, this.currentProcessId);
                    break;
                    
                case ACTION_TYPE.GET_STATUS:
                    result = this.executor.getStatus();
                    // 添加 processId 信息
                    result.currentProcessId = this.currentProcessId;
                    break;
                    
                case ACTION_TYPE.RESUME_FROM_SNAPSHOT:
                    if (!input.processId) {
                        throw new Error('processId is required for resume_from_snapshot');
                    }
                    await this.logger.sdkLog(`Resuming from snapshot: ${input.processId}`);
                    result = await this.executor.resumeFromSnapshot(input.processId);
                    
                    // 如果恢复成功，更新 currentProcessId
                    if (result.success) {
                        this.currentProcessId = input.processId;
                        this.logger.setProcessId(input.processId);
                    }
                    break;
                    
                default:
                    throw new Error(`Unknown action: ${input.action}`);
            }

            // 检查是否所有任务都已完成，如果是则重置 processId
            if (this.currentProcessId) {
                const status = this.executor.getStatus();
                if (status.statistics.total > 0 && 
                    status.statistics.completed === status.statistics.total) {
                    this.currentProcessId = null;
                }
            }

            const resultString = JSON.stringify(result, null, 2);
            
            // 记录 MCP 调用返回结果
            await this.logger.log(`[MCP Response] ${resultString}`);
            
            return resultString;

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            this.logger.error(`Execution failed for action "${input.action}": ${errorMessage}`);
            
            const errorResult = {
                success: false,
                error: errorMessage,
                action: input.action,
                timestamp: dayjs().tz('Asia/Shanghai').toISOString()
            };
            
            const errorResultString = JSON.stringify(errorResult, null, 2);
            
            // 记录错误返回结果
            await this.logger.log(`[MCP Response - Error] ${errorResultString}`);
            
            return errorResultString;
        }
    }

    /**
     * 获取任务描述列表
     */
    private getTaskDescriptions(): string {
        try {
            const tasks = this.taskRepository.findAll();
            const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
            return tasks.map(task => 
                `- ${task.key}: （${task.getDescription(expectedParams)}）`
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

    /**
     * 获取当前执行的 processId
     */
    getCurrentProcessId(): string | null {
        return this.currentProcessId;
    }

    /**
     * 获取任务
     * @param taskKey 任务键
     * @returns 任务对象或 null
     */
    getTask(taskKey: string) {
        return this.taskRepository.findByKey(taskKey);
    }

    /**
     * 获取 Logger 实例，供 MCP 开发者记录工具日志
     * @returns Logger 实例
     */
    getLogger(): Logger {
        return this.logger;
    }
}