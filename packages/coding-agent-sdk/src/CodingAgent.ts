import z from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

// 统一的 Prompt 管理器
class PromptManager {
    // 审批相关 Prompt - 引用 DESC 中的规则
    static getApprovalRequired(scenario: 'immediate' | 'after_validation'): string {
        const baseMessage = `
# NeedApprove - TASK TRANSITION CONTROL

⚠️ MANDATORY STOP: This task requires explicit user approval before proceeding to the next task.

📋 CONTEXT: This is scenario ${scenario === 'immediate' ? '1' : '2'} from the Core Guidelines:
${scenario === 'immediate' 
    ? '- Task has needApprove=true but NO expected → approval required immediately after task execution'
    : '- Task has needApprove=true AND expected → approval required after successful validation'
}

REQUIRED ACTION:
- STOP - Do not execute the next task
- Present your completed work to the user for review  
- WAIT for user to explicitly reply "approve" or "reject"
- Only proceed to next task after receiving approval

This approval controls task transition, not task execution.`;
        
        return baseMessage;
    }

    // 模板遵循 Prompt
    static readonly TEMPLATE_COMPLIANCE = `
    # TEMPLATE COMPLIANCE:
    - Follow the provided template's API shape, naming style, and control flow exactly
    - Treat template as few-shot reference - replace only placeholders with task-specific data
    - If deviation is needed, explain the reason and get approval first`;

    // 验证步骤 Prompt
    static getValidationSteps(hasApproval?: boolean): string {
        const baseSteps = `
# NEXT STEPS REQUIRED:
1. Execute the actionHit to collect data that matches the expected schema
2. MUST call action=validate_submit_result with your structured result
3. Your result must conform to the expected schema structure provided above

IMPORTANT: Do not proceed to next task without successful validation!`;

        if (hasApproval) {
            return `${baseSteps}

📋 NOTE: This task has needApprove=true, so after successful validation, you will need user approval before proceeding to the next task (as per Core Guidelines scenario 2).`;
        }
        
        return baseSteps;
    }

    // 验证成功 Prompt
    static getValidationSuccess(hasApproval: boolean, nextTaskInfo?: {key: string, desc: string}): string {
        if (hasApproval) {
            const approvalMessage = this.getApprovalRequired('after_validation');
            const baseMessage = `# VALIDATION SUCCESSFUL ✅

${approvalMessage}`;
            if (nextTaskInfo) {
                return `${baseMessage}

📋 Next task after approval: ${nextTaskInfo.key} - ${nextTaskInfo.desc}

⛔ REMINDER: This follows the Core Guidelines - approval is mandatory before task transition.`;
            }
            return baseMessage;
        } else {
            if (nextTaskInfo) {
                return `✅ TASK COMPLETED SUCCESSFULLY

🎉 This task has been completed and validated!

📋 NEXT STEPS:
Proceed to next task: ${nextTaskInfo.key} - ${nextTaskInfo.desc}
Call action=execute_task with task="${nextTaskInfo.key}"`;
            } else {
                return `✅ ALL TASKS COMPLETED

🎉 All tasks have been completed successfully!
Call action=get_status to review final results.`;
            }
        }
    }

    // 结果参数说明 Prompt
    static getResultExplanation(context: string): string {
        switch (context) {
            case 'task_execution':
                return `📋 RESULT PARAMETERS EXPLANATION:

- currentTask: Current active task key
- desc: Task description
- actionHit: Specific action instructions to execute
- template: Code template to follow (if provided)
- needApprove: Whether this task requires manual approval
- expected: JSON Schema for the expected result structure, it guides the upper Agent to collect the result JSON string.
- contextualGuidance: Dynamic step-by-step instructions for next actions
- templateGuidance: Template compliance rules (if template provided)`;
                
            case 'validation_success':
                return `📋 RESULT PARAMETERS EXPLANATION:

- ok: true (validation successful)
- currentTask: Current active task key
- nextTask: Information about the next task (key and description)
- contextualGuidance: Dynamic guidance for next steps (includes approval instructions if needApprove=true)`;
                
            case 'validation_failed':
                return `📋 RESULT PARAMETERS EXPLANATION:

- ok: false (validation failed)
- currentTask: Current active task key
- errors: Array of validation errors with path and message
- error: Error type (e.g., 'JSON parsing failed')
- details: Detailed error message for debugging`;
                
            default:
                return `📋 RESULT PARAMETERS EXPLANATION:

No specific explanation available for context: ${context}`;
        }
    }
}

// 当前 MCP 需要执行的 action 类型
export enum ACTION_TYPE {
    // 执行任务
    EXECUTE_TASK = 'execute_task',

    // 获取记忆内容
    GET_MEMORY = 'get_memory',

    // 校验任务产出
    VALIDATE_SUBMIT_RESULT = 'validate_submit_result',

    // 获取任务状态与事件
    GET_STATUS = 'get_status',
}

export enum TaskState {
    PENDING = 'pending',
    RUNNING = 'running',
    COMPLETED = 'completed',
    FAILED = 'failed',
}

export interface Task {
    key: string;
    desc: string;
    inputParams?: z.ZodTypeAny;
    actionHit?: string;
    needApprove?: boolean;
    template?: string;
    expected?: z.ZodTypeAny;
    tools?: string[];
}

export interface SystemGuide {
    desc: string;
}

export interface CodingAgentParams {
    // 当前行为操作
    action: ACTION_TYPE;

    // 当前任务
    currentTask?: string;

    [key: string]: any
}

export default class CodingAgent {
    public readonly name: string;
    public systemPrompt: SystemGuide = {
        desc: ''
    };
    public taskList: Array<Task> = [];
    public currentTask: string = '';

    // 轻量可观测性：状态与事件（内存态）
    private taskStates: Map<string, { state: TaskState; startedAt?: number; updatedAt?: number; attempt: number } > = new Map();
    private events: Array<{ taskKey: string; type: string; ts: number; payloadExcerpt?: any }> = [];

    constructor(name: string) {
        this.name = name;
    }

    public setDesc(desc: string): this {
        this.systemPrompt.desc = desc;
        return this;
    }

    public setTaskList(tasks: Array<Task>): this {
        this.taskList = tasks.map(t => ({
            ...t,
            state: TaskState.PENDING
        }));
        // 初始化状态
        this.taskList.forEach(t => {
            this.taskStates.set(t.key, { state: TaskState.PENDING, attempt: 0 });
        });
        return this;
    }

    public buildDesc(): string {
        const taskDesc = (this.taskList || []).map(t => `- ${t.key}: ${t.inputParams ? JSON.stringify(zodToJsonSchema(t.inputParams)) : ''}（${t.desc}）`).join('\n');

        return `
        ${this.systemPrompt.desc}

        # Core Guidelines
        - This MCP Tool provides orchestration/contract layer - it outputs action instructions but doesn't execute them directly.
        - Execute tasks step by step, starting from the first task: ${this.taskList[0].key}.
        - Follow the contextualGuidance provided in each response for specific next steps.
        - All detailed parameter explanations and rules will be provided dynamically in each MCP response.

        # CRITICAL: Approval Flow Management
        - Approval flow occurs before proceeding to the next task, not immediately when you see needApprove=true.
        - Two scenarios trigger approval:
          1. Task has needApprove=true but NO expected → approval required immediately after task execution
          2. Task has needApprove=true AND expected → approval required after successful validation
        - When approval is triggered, you MUST STOP and wait for explicit user "approve" or "reject".
        - Do NOT proceed to the next task without receiving approval.
        - The approval is a mandatory workflow control point before task transition.

        # Tasks
        ${taskDesc}
        `;
    }

    /**
     * 全量参数用于 MCP 工具的参数收集，但实际会根据具体的 action 类型，去使用不同的参数。
     * 所以全量参数收集时，都是 optional 的。
     * @param actionType 
     * @returns 
     */
    public buildParams(actionType?: ACTION_TYPE) {
        let inputParams = {
            action: z.enum([
                ACTION_TYPE.EXECUTE_TASK, 
                ACTION_TYPE.GET_MEMORY, 
                ACTION_TYPE.VALIDATE_SUBMIT_RESULT, 
                ACTION_TYPE.GET_STATUS
            ]).describe('Current action: execute_task | get_memory | validate_submit_result | get_status'),
            task: z.string().describe('Task key; for execute_task defaults to first task, for validate_submit_result defaults to current task').optional(),
            result: z.string().describe('Only for validate_submit_result: structured output produced by the upper Agent per actionHit and expected, MUST be a JSON string').optional(),
        } as Record<string, z.ZodTypeAny>;

        this.taskList.forEach(t => {
            if(t.inputParams) {
                inputParams[t.key] = t.inputParams;
            }
        });
        
        return inputParams;
    }

    // 取出需要执行的任务，补充完整上下文提供给 AI Agent
    private executeTask(input: Record<string, unknown>): string {
        let { task } = input;
        if(!task) {
            task = this.taskList[0].key;
        }
        const taskItem = this.taskList.find(t => t.key === task);
        if(!taskItem) {
            throw new Error('Task not found');
        }

        // 设置当前任务
        this.currentTask = taskItem.key;

        // 在启动当前任务前，联动将之前仍处于 RUNNING 的任务标记为 COMPLETED（表示已进入下一阶段）
        const currentIndex = this.taskList.findIndex(t => t.key === taskItem.key);
        if(currentIndex > 0) {
            for(let i = 0; i < currentIndex; i++) {
                const prev = this.taskList[i];
                const prevState = this.taskStates.get(prev.key);
                if(prevState && prevState.state === TaskState.RUNNING) {
                    const now = Date.now();
                    this.taskStates.set(prev.key, {
                        state: TaskState.COMPLETED,
                        startedAt: prevState.startedAt,
                        updatedAt: now,
                        attempt: prevState.attempt,
                    });
                    this.events.push({ taskKey: prev.key, type: 'TASK_COMPLETED', ts: now });
                }
            }
        }

        // 记录事件与状态
        const now = Date.now();
        this.events.push({ taskKey: taskItem.key, type: 'TASK_STARTED', ts: now });
        const cur = this.taskStates.get(taskItem.key) || { state: TaskState.PENDING, attempt: 0 };
        this.taskStates.set(taskItem.key, { state: TaskState.RUNNING, startedAt: cur.startedAt ?? now, updatedAt: now, attempt: cur.attempt });

        const baseResult = {
            currentTask: this.currentTask,
            desc: taskItem.desc,
            actionHit: taskItem.actionHit,
            template: taskItem.template,
            needApprove: taskItem.needApprove,
            expected: taskItem.expected ? zodToJsonSchema(taskItem.expected) : ''
        };

        // 使用统一的输出构建函数
        const result = this.buildOutput(baseResult, taskItem, 'task_execution');

        return JSON.stringify(result, null, 2);
    }

    // 获取下一个任务
    private getNextTask(currentTaskKey: string): Task | null {
        const currentIndex = this.taskList.findIndex(t => t.key === currentTaskKey);
        if (currentIndex >= 0 && currentIndex < this.taskList.length - 1) {
            return this.taskList[currentIndex + 1];
        }
        return null;
    }

    // 统一的输出构建函数
    private buildOutput(data: any, taskItem?: Task, context?: 'task_execution' | 'validation_success' | 'validation_failed' | 'task_completed'): any {
        const result: any = { ...data };
        
        // 添加动态结果参数说明
        if (context) {
            result.resultExplanation = PromptManager.getResultExplanation(context);
        }
        
        // 根据上下文添加相应的引导
        switch (context) {
            case 'task_execution':
                if (taskItem) {
                    // 添加 template 相关的动态说明
                    if (taskItem.template) {
                        result.templateGuidance = PromptManager.TEMPLATE_COMPLIANCE;
                    }
                    
                    // 情况1: 任务下发后，无 expected 有 needApproval
                    if (!taskItem.expected && taskItem.needApprove) {
                        result.contextualGuidance = PromptManager.getApprovalRequired('immediate');
                    }
                    // 有 expected 的情况，添加验证引导
                    else if (taskItem.expected) {
                        result.contextualGuidance = PromptManager.getValidationSteps(taskItem.needApprove);
                    }
                }
                break;
                
            case 'validation_success':
                const nextTask = this.getNextTask(taskItem?.key || '');
                const nextTaskInfo = nextTask ? { key: nextTask.key, desc: nextTask.desc } : undefined;
                
                if (taskItem?.needApprove) {
                    // 情况2: 有 expected 则在 validate 流程里下发审核流程说明
                    result.contextualGuidance = PromptManager.getValidationSuccess(true, nextTaskInfo);
                    
                    // 添加下一个任务信息用于动态上下文
                    if (nextTaskInfo) {
                        result.nextTask = nextTaskInfo;
                    }
                } else {
                    // 任务完成，提供下一任务信息
                    result.contextualGuidance = PromptManager.getValidationSuccess(false, nextTaskInfo);
                    if (nextTaskInfo) {
                        result.nextTask = nextTaskInfo;
                    }
                }
                break;
        }
        
        return result;
    }

    // 执行校验逻辑：对提交的 result 按任务 expected 进行 zod 校验
    private executeValidation(input: any): string {
        const taskKey = input.task || this.currentTask || this.taskList[0]?.key;
        const taskItem = this.taskList.find(t => t.key === taskKey);
        if(!taskItem) {
            return JSON.stringify({ ok: false, error: 'Task not found', currentTask: this.currentTask, requestedTask: taskKey });
        }
        // 若未配置 expected，视为跳过架构校验，但仍可进入完成流
        if(!taskItem.expected || Object.keys(taskItem.expected).length === 0) {
            const now = Date.now();
            this.events.push({ taskKey: taskItem.key, type: 'TASK_VALIDATION_SKIPPED_OK', ts: now });
            const prev = this.taskStates.get(taskItem.key) || { state: TaskState.PENDING, attempt: 0 };
            const nextState = taskItem.needApprove ? TaskState.RUNNING : TaskState.COMPLETED;
            this.taskStates.set(taskItem.key, { state: nextState, startedAt: prev.startedAt, updatedAt: now, attempt: prev.attempt });
            if(nextState === TaskState.COMPLETED) {
                this.events.push({ taskKey: taskItem.key, type: 'TASK_COMPLETED', ts: now });
            }
            const baseResult = { ok: true, currentTask: this.currentTask };
            
            // 使用统一的输出构建函数
            const result = this.buildOutput(baseResult, taskItem, 'validation_success');
            
            return JSON.stringify(result);
        }
        const expectedSchema = taskItem.expected as z.ZodTypeAny;
        
        // 尝试解析 JSON 字符串格式的 result
        let resultData = input.result;
        if (typeof input.result === 'string') {
            try {
                resultData = JSON.parse(input.result);
            } catch (e) {
                // JSON 解析失败，返回具体的解析错误
                const errorMessage = e instanceof Error ? e.message : String(e);
                const now = Date.now();
                this.events.push({ taskKey: taskItem.key, type: 'TASK_VALIDATION_JSON_PARSE_FAIL', ts: now, payloadExcerpt: { error: errorMessage } });
                return JSON.stringify({ 
                    ok: false, 
                    error: 'JSON parsing failed', 
                    details: `Failed to parse result as JSON: ${errorMessage}`,
                    currentTask: this.currentTask,
                    originalResult: input.result.substring(0, 200) + (input.result.length > 200 ? '...' : '')
                }, null, 2);
            }
        }
        
        const parseResult = expectedSchema.safeParse(resultData);
        if(parseResult.success) {
            const now = Date.now();
            this.events.push({ taskKey: taskItem.key, type: 'TASK_VALIDATION_OK', ts: now });
            const prev = this.taskStates.get(taskItem.key) || { state: TaskState.PENDING, attempt: 0 };
            // 如果无需人工审核，则认为完成，否则保持 RUNNING 等待审批
            const nextState = taskItem.needApprove ? TaskState.RUNNING : TaskState.COMPLETED;
            this.taskStates.set(taskItem.key, { state: nextState, startedAt: prev.startedAt, updatedAt: now, attempt: prev.attempt });
            if(nextState === TaskState.COMPLETED) {
                this.events.push({ taskKey: taskItem.key, type: 'TASK_COMPLETED', ts: now });
            }
            const baseResult = { ok: true, currentTask: this.currentTask };
            
            // 使用统一的输出构建函数
            const result = this.buildOutput(baseResult, taskItem, 'validation_success');
            
            return JSON.stringify(result);
        }
        const issues = parseResult.error?.issues?.map((iss: any) => ({
            path: iss.path,
            message: iss.message
        })) || [];
        const now = Date.now();
        this.events.push({ taskKey: taskItem.key, type: 'TASK_VALIDATION_FAIL', ts: now, payloadExcerpt: { errors: issues.slice(0, 3) } });
        const prev = this.taskStates.get(taskItem.key) || { state: TaskState.PENDING, attempt: 0 };
        this.taskStates.set(taskItem.key, { state: TaskState.RUNNING, startedAt: prev.startedAt, updatedAt: now, attempt: prev.attempt + 1 });
        const baseResult = { ok: false, errors: issues, currentTask: this.currentTask };
        const result = this.buildOutput(baseResult, taskItem, 'validation_failed');
        return JSON.stringify(result, null, 2);
    }

    // 获取任务状态与最近事件
    private executeGetStatus(input: any): string {
        const tasks = this.taskList.map(t => {
            const s = this.taskStates.get(t.key) || { state: TaskState.PENDING, attempt: 0 };
            return {
                taskKey: t.key,
                state: s.state,
                startedAt: s.startedAt,
                updatedAt: s.updatedAt,
                attempt: s.attempt,
            };
        });
        const recentEvents = this.events.slice(-50);
        return JSON.stringify({ 
            tasks, 
            recentEvents,
        }, null, 2);
    }

    // 执行 MCP 工具
    public execute(input: any) {
        // 执行任务
        if(input.action === ACTION_TYPE.EXECUTE_TASK) {
            return this.executeTask(input);
        }

        // 执行校验
        if(input.action === ACTION_TYPE.VALIDATE_SUBMIT_RESULT) {
            return this.executeValidation(input);
        }

        // 获取状态快照
        if(input.action === ACTION_TYPE.GET_STATUS) {
            return this.executeGetStatus(input);
        }

        return ''
    }
}