import { Task, TaskRepository } from './Task.js';
import { PromptBuilder } from './PromptBuilder.js';
import { TaskStateEnum, ActionInput, TaskResult, ValidationResult, MemoryContent, InspectorEventType } from './types.js';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { MemoryService } from './MemoryService.js';
import { Logger } from './Logger.js';
import { SnapshotService } from './SnapshotService.js';
import { InspectorClient } from './InspectorClient.js';
import dayjs from 'dayjs'; // dayjs 插件已在 utils.ts 统一初始化

/**
 * 验证服务
 */
export class ValidationService {
    validate(task: Task, result: unknown): ValidationResult {
        if (!task.isValidationRequired()) {
            // 无 expected 的任务：空值容忍与透传
            let dataToReturn = result;
            if (typeof result === 'string') {
                // 尝试解析 JSON，失败或为空时返回空对象
                if (result.trim() === '') {
                    dataToReturn = {};
                } else {
                    try {
                        dataToReturn = JSON.parse(result);
                    } catch {
                        // JSON 解析失败时，返回空对象
                        dataToReturn = {};
                    }
                }
            }
            return { isValid: true, data: dataToReturn };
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
    private promptBuilder: PromptBuilder;
    private memoryService: MemoryService;
    private snapshotService: SnapshotService;
    private logger: Logger;
    private toolName: string;
    private inspectorClient?: InspectorClient;

    constructor(
        private validationService: ValidationService,
        private taskRepository: TaskRepository,
        logger?: Logger,
        toolName?: string,
        memoryDir?: string,
        snapshotDir?: string,
        inspectorClient?: InspectorClient
    ) {
        this.promptBuilder = new PromptBuilder();
        this.logger = logger || new Logger();
        this.memoryService = new MemoryService(memoryDir, this.logger);
        this.snapshotService = new SnapshotService(snapshotDir, this.logger);
        this.toolName = toolName || 'unknown';
        this.inspectorClient = inspectorClient;
    }

    async executeTask(taskKey?: string, processId?: string | null): Promise<TaskResult> {
        try {
            // 在执行新任务前，检查是否有处于 waiting_approval 状态的任务
            // 如果有，说明用户已批准，将其状态更新为 completed
            const allTasks = this.taskRepository.findAll();
            for (const t of allTasks) {
                const state = this.taskRepository.getTaskState(t.key);
                if (state && state.state === TaskStateEnum.WAITING_APPROVAL) {
                    await this.logger.sdkLog(`[Approval] Auto-completing previously approved task: ${t.key}`);
                    await this.logger.log(`[Approval Confirmed] ${t.key} - user approved, task completed`);
                    
                    // 更新状态为 completed
                    this.taskRepository.transitionTaskTo(t.key, TaskStateEnum.COMPLETED, this.inspectorClient, processId);
                    
                    // 发送任务完成事件
                    if (this.inspectorClient && this.inspectorClient.isEnabled() && processId) {
                        const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
                        this.inspectorClient.sendEvent(
                            InspectorEventType.TASK_EXECUTION_EVENT,
                            processId,
                            {
                                event: 'task_completed',
                                taskKey: t.key,
                                description: t.getDescription(expectedParams),
                                validation: {
                                    isValid: true,
                                },
                                timestamp: Date.now(),
                            }
                        ).catch(() => {
                            // 静默失败
                        });
                    }
                    
                    // 写入 memory（如果需要）
                    if (t.shouldSaveMemory() && processId) {
                        await this.logger.sdkLog(`Writing memory for approved task ${t.key}...`);
                        const taskResult = this.taskRepository.getTaskResult(t.key);
                        if (taskResult) {
                            await this.writeTaskMemory(t, taskResult, processId);
                            await this.logger.sdkLog(`Memory written successfully for approved task ${t.key}`);
                        }
                    }
                }
            }
            
            // 获取任务
            const task = taskKey 
                ? this.taskRepository.findByKey(taskKey)
                : this.taskRepository.getFirstTask();
                
            if (!task) {
                throw new Error(taskKey ? `Task not found: ${taskKey}` : 'No tasks available');
            }

            // 构建提示词和结果结构（传入之前任务的结果）
            const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();

            // 检查是否有 action 函数，决定初始状态
            const action = task.getAction();
            const initialState = action ? TaskStateEnum.ACTION_EXECUTING : TaskStateEnum.WAITING_SUBMIT;
            
            // 更新状态
            this.taskRepository.transitionTaskTo(task.key, initialState, this.inspectorClient, processId);
            
            // 记录任务开始执行
            await this.logger.log(`[Task Started] ${task.key} - ${task.getDescription(expectedParams)}`);

            // 发送任务执行开始事件
            if (this.inspectorClient && this.inspectorClient.isEnabled() && processId) {
                this.inspectorClient.sendEvent(
                    InspectorEventType.TASK_EXECUTION_EVENT,
                    processId,
                    {
                        event: 'task_started',
                        taskKey: task.key,
                        description: task.getDescription(expectedParams),
                        timestamp: Date.now(),
                    }
                ).catch(() => {
                    // 静默失败
                });
                
                // 发送 Input 数据事件
                this.inspectorClient.sendEvent(
                    InspectorEventType.TASK_IO_DATA,
                    processId,
                    {
                        taskKey: task.key,
                        input: expectedParams,
                        timestamp: Date.now(),
                    }
                ).catch(() => {
                    // 静默失败
                });
            }

            // 加载 memory
            const useMemoryKeys = task.getUseMemory(expectedParams);
            await this.logger.sdkLog(`Task ${task.key} useMemory: ${JSON.stringify(useMemoryKeys)}, processId=${processId}`);
            if (useMemoryKeys.length > 0 && processId) {
                await this.logger.sdkLog(`Loading memories for task ${task.key}...`);
                const memories = await this.memoryService.loadMemories(useMemoryKeys, processId);
                await this.logger.sdkLog(`Loaded ${Object.keys(memories).length} memories: ${Object.keys(memories).join(', ')}`);
                expectedParams._memory = memories;
            }

            // 执行 action 函数（如果有的话）- 必须在构建 prompt 之前执行
            let actionResult: any = undefined;
            let actionError: { message: string; stack?: string } | undefined;
            await this.logger.sdkLog(`Task ${task.key}: checking action function, hasAction=${!!action}`);
            if (action) {
                await this.logger.sdkLog(`Task ${task.key}: executing action function...`);
                await this.logger.log(`[Action Executing] ${task.key} - action function started`);
                try {
                    actionResult = await task.executeAction(expectedParams);
                    await this.logger.sdkLog(`Task ${task.key}: action executed successfully, actionResult=${JSON.stringify(actionResult)}`);
                    await this.logger.log(`[Action Completed] ${task.key} - action function finished successfully`);
                    
                    // 保存 actionResult 到任务仓库
                    this.taskRepository.setTaskResult(task.key, actionResult, 'action');
                    
                    // Action 执行完成，状态转为 WAITING_SUBMIT
                    this.taskRepository.transitionTaskTo(task.key, TaskStateEnum.WAITING_SUBMIT, this.inspectorClient, processId);
                    
                    // 发送 actionResult 数据事件
                    if (this.inspectorClient && this.inspectorClient.isEnabled() && processId) {
                        this.inspectorClient.sendEvent(
                            InspectorEventType.TASK_IO_DATA,
                            processId,
                            {
                                taskKey: task.key,
                                actionResult,
                                timestamp: Date.now(),
                            }
                        ).catch(() => {
                            // 静默失败
                        });
                    }
                } catch (error) {
                    const errMsg = error instanceof Error ? error.message : String(error);
                    const errStack = error instanceof Error ? error.stack : undefined;
                    await this.logger.sdkLog(`Task ${task.key}: action execution failed: ${errMsg}`);
                    // 发送任务执行失败事件
                    if (this.inspectorClient && this.inspectorClient.isEnabled() && processId) {
                        const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
                        this.inspectorClient.sendEvent(
                            InspectorEventType.TASK_EXECUTION_EVENT,
                            processId,
                            {
                                event: 'task_failed',
                                taskKey: task.key,
                                description: task.getDescription(expectedParams),
                                error: {
                                    message: errMsg,
                                    stack: errStack,
                                },
                                timestamp: Date.now(),
                            }
                        ).catch(() => {
                            // 静默失败
                        });
                    }
                    
                    // 严格阻断：将任务标记为 FAILED，并返回最小错误信息
                    this.taskRepository.transitionTaskTo(task.key, TaskStateEnum.FAILED, this.inspectorClient, processId);
                    actionError = { message: errMsg, stack: errStack };
                    const snapshotDir = this.snapshotService.getSnapshotDir();
                    const suggestedSnapshot = processId ? `${this.toolName}_${processId}_inprogress.json` : null;
                    return {
                        success: false,
                        processId: processId || undefined,
                        data: {
                            currentTask: task.key,
                            actionError,
                            logPath: this.logger.getLogFilePath(),
                            snapshotDir,
                            snapshotSuggestedFile: suggestedSnapshot,
                            resumeHint: processId 
                                ? `修复后可加载 ${snapshotDir}/${suggestedSnapshot}` 
                                : '修复后可加载最新的 snapshot 文件'
                        },
                        error: errMsg
                    };
                }
                
                // 保持 WAITING_SUBMIT 状态，等待 submit_and_next 来推进
                await this.logger.sdkLog(`Task ${task.key}: action executed, task is in waiting_submit state until submit_and_next`);
            } else {
                await this.logger.sdkLog(`Task ${task.key}: no action function configured, task is in waiting_submit state`);
            }

            // 构建 prompt（在 action 执行之后，这样可以在 prompt 中包含 actionResult）
            const prompt = this.promptBuilder.build(task, expectedParams, actionResult);
            
            const baseResult = {
                currentTask: task.key,
                desc: task.getDescription(expectedParams),
                template: task.getTemplate(expectedParams),
                needApprove: task.requiresApproval(),
                expected: task.getValidationSchema() ? this.schemaToJson(task.getValidationSchema()!) : undefined,
                prompt,
                instruction: task.getInstruction(expectedParams)
            };

            // 构建最终结果
            const finalData = {
                ...baseResult,
                ...(actionResult !== undefined && { actionResult })
            };
            await this.logger.sdkLog(`Task ${task.key}: building final result, hasActionResult=${actionResult !== undefined}`);
            if (actionResult !== undefined) {
                await this.logger.sdkLog(`Task ${task.key}: actionResult will be included in response`);
            }
            return {
                success: true,
                processId: processId || undefined,
                data: finalData
            };

        } catch (error) {
            return {
                success: false,
                processId: processId || undefined,
                error: error instanceof Error ? error.message : String(error)
            };
        }
    }

    async validateResult(taskKey: string, result: string, processId?: string | null): Promise<any> {
        const task = this.taskRepository.findByKey(taskKey);
        if (!task) {
            throw new Error(`Task not found: ${taskKey}`);
        }

        // 严格阻断：若任务处于 FAILED 状态，则禁止推进
        const state = this.taskRepository.getTaskState(taskKey);
        if (state && state.state === TaskStateEnum.FAILED) {
            await this.logger.sdkLog(`Task ${taskKey}: submit_and_next blocked due to FAILED state`);
            const snapshotDir = this.snapshotService.getSnapshotDir();
            const suggestedSnapshot = processId ? `${this.toolName}_${processId}_inprogress.json` : null;
            return {
                success: false,
                processId: processId || undefined,
                data: {
                    currentTask: taskKey,
                    logPath: this.logger.getLogFilePath(),
                    snapshotDir,
                    snapshotSuggestedFile: suggestedSnapshot,
                    resumeHint: processId 
                        ? `修复后可加载 ${snapshotDir}/${suggestedSnapshot}` 
                        : '修复后可加载最新的 snapshot 文件'
                },
                error: `Task \"${taskKey}\" failed in action phase. Please inspect logs and re-run execute_task after fix.`
            };
        }

        // 开始校验，状态转为 VALIDATING
        this.taskRepository.transitionTaskTo(taskKey, TaskStateEnum.VALIDATING, this.inspectorClient, processId);
        await this.logger.log(`[Validation Started] ${taskKey} - validating result`);

        const validationResult = this.validationService.validate(task, result);

        if (validationResult.isValid) {
            // 存储验证结果到任务仓库
            this.taskRepository.setTaskResult(taskKey, validationResult.data, 'expected');
            
            // 发送 expectedResult 数据事件
            if (this.inspectorClient && this.inspectorClient.isEnabled() && processId) {
                await this.logger.sdkLog(`[Inspector] Sending TASK_IO_DATA for ${taskKey}, expectedResult keys: ${Object.keys(validationResult.data || {}).join(', ')}`);
                this.inspectorClient.sendEvent(
                    InspectorEventType.TASK_IO_DATA,
                    processId,
                    {
                        taskKey,
                        expectedResult: validationResult.data,
                        timestamp: Date.now(),
                    }
                ).catch(() => {
                    // 静默失败
                });
            }
            
            // 根据是否需要审批，设置不同的状态
            const needsApproval = task.requiresApproval();
            const nextState = needsApproval ? TaskStateEnum.WAITING_APPROVAL : TaskStateEnum.COMPLETED;
            this.taskRepository.transitionTaskTo(taskKey, nextState, this.inspectorClient, processId);
            
            // 记录校验完成
            if (needsApproval) {
                await this.logger.log(`[Validation Passed] ${taskKey} - waiting for approval`);
            } else {
                await this.logger.log(`[Task Completed] ${taskKey} - validation passed, task completed`);
            }
            
            // 发送任务执行完成事件（如果不需要审批）
            if (!needsApproval && this.inspectorClient && this.inspectorClient.isEnabled() && processId) {
                const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
                this.inspectorClient.sendEvent(
                    InspectorEventType.TASK_EXECUTION_EVENT,
                    processId,
                    {
                        event: 'task_completed',
                        taskKey,
                        description: task.getDescription(expectedParams),
                        validation: {
                            isValid: validationResult.isValid,
                        },
                        timestamp: Date.now(),
                    }
                ).catch(() => {
                    // 静默失败
                });
            }
            
            // 如果不需要审批，执行 memory 写入
            if (!needsApproval) {
                // 写入 memory（任务完全完成后）
                await this.logger.sdkLog(`Task ${taskKey}: shouldSaveMemory=${task.shouldSaveMemory()}, processId=${processId}, memoryType=${task.getMemoryType()}`);
                if (task.shouldSaveMemory() && processId) {
                    await this.logger.sdkLog(`Writing memory for task ${taskKey}...`);
                    await this.writeTaskMemory(task, validationResult.data, processId);
                    await this.logger.sdkLog(`Memory written successfully for task ${taskKey}`);
                }
            } else {
                // 需要审批，在审批通过后才会真正标记为 COMPLETED
                await this.logger.sdkLog(`Task ${taskKey}: validation passed, waiting for approval`);
            }

            // 保存快照（无论是否需要审批，只要验证通过就保存）
            let snapshotFilePath: string | null = null;
            const shouldSave = this.shouldSaveSnapshot(task);
            await this.logger.sdkLog(`Snapshot check: shouldSave=${shouldSave}, processId=${processId}, task=${taskKey}`);
            
            if (shouldSave && processId) {
                await this.logger.sdkLog(`Attempting to save snapshot for task=${taskKey}`);
                snapshotFilePath = await this.saveSnapshot(processId, taskKey);
                await this.logger.sdkLog(`Snapshot saved: ${snapshotFilePath}`);
            } else {
                await this.logger.sdkLog(`Snapshot not saved: shouldSave=${shouldSave}, processId=${processId}`);
            }

            // 获取下一个任务信息
            const nextTask = this.taskRepository.getNextTask(taskKey, this.taskRepository.getAllTaskResultsAsRecord());
            
            // 检测工作流是否完成（没有下一个任务时），触发归档
            if (snapshotFilePath && !nextTask && processId) {
                await this.logger.sdkLog(`Workflow completed (no next task), archiving snapshot`);
                await this.snapshotService.archiveSnapshot(processId, this.toolName);
            }
            
            return {
                success: true,
                processId: processId || undefined,
                currentTask: taskKey,
                validation: validationResult,
                nextTask: nextTask ? { 
                    key: nextTask.key, 
                    desc: nextTask.getDescription(this.taskRepository.getAllTaskResultsAsRecord())
                } : null,
                needsApproval: task.requiresApproval()
            };
        } else {
            return {
                success: false,
                processId: processId || undefined,
                currentTask: taskKey,
                validation: validationResult,
                errors: validationResult.errors
            };
        }
    }

    getStatus(): any {
        const allStates = this.taskRepository.getAllTaskStates();
        const statistics = this.taskRepository.getStatistics();
        const tasks = this.taskRepository.findAll();

        const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
        const taskStates = tasks.map(task => {
            const state = allStates.get(task.key);
            return {
                taskKey: task.key,
                description: task.getDescription(expectedParams),
                state: state ? {
                    taskKey: task.key,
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
     * 写入任务 memory
     * @param task 任务对象
     * @param data 验证通过的数据
     * @param processId 工作流进程 ID
     */
    private async writeTaskMemory(task: Task, data: any, processId: string): Promise<void> {
        try {
            const memoryType = task.getMemoryType();
            
            await this.logger.sdkLog(`writeTaskMemory called for task ${task.key}, memoryType=${memoryType}`);
            
            // 目前只支持 file 类型
            if (memoryType !== 'file') {
                await this.logger.sdkLog(`Memory type "${memoryType}" is not yet implemented, skipping...`);
                return;
            }

            const expectedParams = this.taskRepository.getAllTaskResultsAsRecord();
            const memoryContent: MemoryContent = {
                taskKey: task.key,
                description: task.getDescription(expectedParams),
                executedAt: dayjs().tz('Asia/Shanghai').toISOString(),
                status: 'completed',
                context: expectedParams,
                instruction: task.getInstruction(expectedParams),
                template: task.hasTemplate() ? task.getTemplate(expectedParams) : undefined,
                result: data,
                validationSchema: task.getValidationSchema() ? this.schemaToJson(task.getValidationSchema()!) : undefined,
                prompt: this.promptBuilder.build(task, expectedParams)
            };

            await this.logger.sdkLog(`Calling memoryService.writeMemory with processId=${processId}`);
            await this.memoryService.writeMemory(memoryContent, processId);
            await this.logger.sdkLog(`memoryService.writeMemory completed`);
        } catch (error) {
            await this.logger.sdkLog(`Failed to write memory for task ${task.key}: ${error instanceof Error ? error.message : String(error)}`);
            // 不抛出错误，避免阻塞任务执行
        }
    }

    /**
     * 获取任务仓库
     * @returns 任务仓库实例
     */
    getTaskRepository(): TaskRepository {
        return this.taskRepository;
    }

    // 新增：判断是否需要保存快照
    private shouldSaveSnapshot(task: Task): boolean {
        return task.config.enableSnapshot !== false;  // 默认 true
    }

    // 新增：保存快照
    private async saveSnapshot(processId: string, currentTaskKey: string): Promise<string | null> {
        try {
            await this.logger.sdkLog(`Saving snapshot for tool=${this.toolName}, task=${currentTaskKey}`);
            const snapshot = this.taskRepository.createSnapshot(processId, currentTaskKey, this.toolName);
            const snapshotPath = await this.snapshotService.saveSnapshot(snapshot);
            await this.logger.sdkLog(`Snapshot saved successfully`);
            return snapshotPath;
        } catch (error) {
            await this.logger.sdkLog(`Failed to save snapshot: ${error instanceof Error ? error.message : String(error)}`);
            return null;
        }
    }

    // 新增：从快照恢复
    async resumeFromSnapshot(processId: string): Promise<{ success: boolean; currentTask?: string; error?: string }> {
        try {
            await this.logger.sdkLog(`Attempting to resume from snapshot: tool=${this.toolName}`);
            
            const snapshot = await this.snapshotService.loadLatestSnapshot(this.toolName);
            if (!snapshot) {
                return { success: false, error: 'No snapshot found for this tool' };
            }

            // 恢复任务状态和结果
            this.taskRepository.restoreFromSnapshot(snapshot);
            
            await this.logger.sdkLog(`Snapshot restored, current task: ${snapshot.currentTaskKey}`);
            
            // 获取下一个任务
            const nextTask = this.taskRepository.getNextTask(
                snapshot.currentTaskKey,
                this.taskRepository.getAllTaskResultsAsRecord()
            );

            return {
                success: true,
                currentTask: nextTask?.key || snapshot.currentTaskKey
            };
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            await this.logger.sdkLog(`Failed to resume from snapshot: ${errorMessage}`);
            return { success: false, error: errorMessage };
        }
    }
}
