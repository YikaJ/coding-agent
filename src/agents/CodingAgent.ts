import z from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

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
    role: string;
    goal: string;
    desc: string;
    constraints: string[];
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
        role: '',
        goal: '',
        desc: '',
        constraints: []
    };
    public taskList: Array<Task> = [];
    public currentTask: string = '';

    // 轻量可观测性：状态与事件（内存态）
    private taskStates: Map<string, { state: TaskState; startedAt?: number; updatedAt?: number; attempt: number } > = new Map();
    private events: Array<{ taskKey: string; type: string; ts: number; payloadExcerpt?: any }> = [];

    constructor(name: string) {
        this.name = name;
    }

    public setRole(role: string): this {
        this.systemPrompt.role = role;
        return this;
    }
    
    public setDesc(desc: string): this {
        this.systemPrompt.desc = desc;
        return this;
    }
    
    public setGoal(goal: string): this {
        this.systemPrompt.goal = goal;
        return this;
    }

    public setConstraints(constraints: string[]): this {
        this.systemPrompt.constraints = constraints;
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
        # Role
        ${this.systemPrompt.role}

        # Guidelines
        - This MCP Tool is only for help your agent execute the action, but do not execute the action.
        - You should always collect the input params from your context, especially the required params.
        - You have to execute step by step, start from the first task ${this.taskList[0].key}.
        - For each step, you MUST submit your structured output with action=validate_submit_result so that we can validate it against the task.expected (zod → JSON Schema). If validation fails, fix by following the structured errors and resubmit.
        - Observability: You can query all task states/events via action=get_status.
          - When to call get_status:
            - Only after ALL tasks are finished, call once to summarize final states and obtain a snapshot.
        - Approval Policy:
          - If needApprove=true, you MUST first execute actionHit and produce the structured result that satisfies expected, then decide whether to request approval.
          - Never pause for approval before producing and validating the expected-shaped result.
          - When requesting approval, include a brief, structured summary of changes/impact to help decision-making.
        - Template Compliance Policy:
          - When a task provides template, you MUST treat it as a few-shot reference and FOLLOW its API shape, naming style, call sites, and control flow. Do not invent alternative patterns unless explicitly asked.
          - Your generated code MUST be isomorphic to the template: same function boundaries, event names, and logging/instrumentation calls where applicable. Replace only placeholders with task-specific data.
          - Include a short self-check list before submission: (1) API shape matches template; (2) Call sites preserved; (3) Naming/style consistent; (4) No extra side effects.
          - If you must deviate, FIRST explain deviation reason and obtain approval (needApprove or explicit instruction). Otherwise, deviation is not allowed.
        - Reflection & Contradiction Handling:
          - You are encouraged to reflect, question assumptions, and identify potential issues proactively.
          - If any self-contradiction or conflicting instructions are detected (within template, constraints, or tasks), you MUST pause execution, present the contradiction explicitly, and ask the user to decide. Update the contradiction point according to the user's decision and proceed.
        
        # Params Explained
        - action: current action, value is execute_task | get_memory | validate_submit_result | get_status
        - task: task key, if not set, will use the first task
        - result: when action=validate_submit_result, the structured output to be validated

        # Result Explained
        - When action=execute_task:
          - actionHit: action hit, when you receive it, you should execute the action what it explained.
          - template: template, when you receive template, your action should fllow the coding template to help you to write codes.
          - needApprove: need approve, when you receive it, you should stop the task and ask user to approve the action.The answer should be yes or no.when the answer is yes, you should continue the task.when the answer is no, you should stop the task.
          - expected: expected, when you receive it, you should try to collect the next task params from the context which is expected.
        - When action=validate_submit_result:
          - validation: we will return { ok: true } on success, or { ok: false, errors: [{ path, message }] } on failure. This is the validation response for the submitted result.
        - When action=get_status:
          - status: { taskKey, state, startedAt, updatedAt, attempt, recentEvents }

        
        # Goal
        ${this.systemPrompt.goal}
        
        # Description
        ${this.systemPrompt.desc}
        
        # Constraints
        ${this.systemPrompt.constraints.map(c => `- ${c}`).join('\n')}
        
        # Tasks
        Here are the tasks you need to complete: 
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
            task: z.string().describe('Task key; defaults to the first task').optional(),
            result: z.unknown().describe('Only for validate_submit_result: structured output produced by the upper Agent per actionHit and expected').optional(),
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

        const result = {
            taskKey: taskItem.key,
            desc: taskItem.desc,
            actionHit: taskItem.actionHit,
            template: taskItem.template,
            needApprove: taskItem.needApprove,
            expected: taskItem.expected ? zodToJsonSchema(taskItem.expected) : ''
        };

        return JSON.stringify(result, null, 2);
    }

    // 执行校验逻辑：对提交的 result 按任务 expected 进行 zod 校验
    private executeValidation(input: any): string {
        const taskKey = input.task || this.taskList[0]?.key;
        const taskItem = this.taskList.find(t => t.key === taskKey);
        if(!taskItem) {
            return JSON.stringify({ ok: false, error: 'Task not found' });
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
            return JSON.stringify({ ok: true });
        }
        const expectedSchema = taskItem.expected as z.ZodTypeAny;
        const parseResult = expectedSchema.safeParse(input.result);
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
            return JSON.stringify({ ok: true });
        }
        const issues = parseResult.error?.issues?.map((iss: any) => ({
            path: iss.path,
            message: iss.message
        })) || [];
        const now = Date.now();
        this.events.push({ taskKey: taskItem.key, type: 'TASK_VALIDATION_FAIL', ts: now, payloadExcerpt: { errors: issues.slice(0, 3) } });
        const prev = this.taskStates.get(taskItem.key) || { state: TaskState.PENDING, attempt: 0 };
        this.taskStates.set(taskItem.key, { state: TaskState.RUNNING, startedAt: prev.startedAt, updatedAt: now, attempt: prev.attempt + 1 });
        return JSON.stringify({ ok: false, errors: issues }, null, 2);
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
            this.currentTask = input.currentTask || '';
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