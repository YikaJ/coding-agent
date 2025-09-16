import z from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

// 当前 MCP 需要执行的 action 类型
export enum ACTION_TYPE {
    // 执行任务
    EXECUTE_TASK = 'execute_task',

    // 获取记忆内容
    GET_MEMORY = 'get_memory',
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
        
        # Params Explained
        - action: current action, value is execute_task or get_memory
        - task: task key, if not set, will use the first task

        # Result Explained
        - actionHit: action hit, when you receive it, you should execute the action what it explained.
        - template: template, when you receive template, your action should fllow the coding template to help you to write codes.
        - needApprove: need approve, when you receive it, you should stop the task and ask user to approve the action.The answer should be yes or no.when the answer is yes, you should continue the task.when the answer is no, you should stop the task.
        - expected: expected, when you receive it, you should try to collect the next task params from the context which is expected.

        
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
            action: z.enum([ACTION_TYPE.EXECUTE_TASK, ACTION_TYPE.GET_MEMORY]).describe('当前行为操作, 参数为 execute_task 或 get_memory'),
            task: z.string().describe('任务key，不传则使用第一个任务').optional(),
        } as Record<string, z.ZodTypeAny>;

        this.taskList.forEach(t => {
            if(t.inputParams) {
                inputParams[t.key] = t.inputParams;
            }
        });
        
        return inputParams;
    }

    // 校验 input 输入
    // 使用 zod 进行参数校验
    validateInput(input: unknown): boolean {
        const paramsSchema = this.buildParams();
        // const result = z.safeParse(z.object(paramsSchema), input);
        return true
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

    // 执行 MCP 工具
    public execute(input: any) {
        if(input.action === ACTION_TYPE.EXECUTE_TASK) {
            this.currentTask = input.currentTask || '';
            return this.executeTask(input);
        }

        return ''
    }
}