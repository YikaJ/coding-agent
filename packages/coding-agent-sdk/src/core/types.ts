import z from "zod";

// 基础类型定义
export enum TaskStateEnum {
    PENDING = 'pending',
    RUNNING = 'running',
    COMPLETED = 'completed',
    FAILED = 'failed',
}

export enum ACTION_TYPE {
    EXECUTE_TASK = 'execute_task',
    GET_MEMORY = 'get_memory',
    VALIDATE_SUBMIT_RESULT = 'validate_submit_result',
    GET_STATUS = 'get_status',
}

// 任务配置
export interface TaskConfig {
    key: string;
    desc: string | ((expectedParams: Record<string, any>) => string);
    inputParams?: z.ZodTypeAny;
    actionHit?: string | ((expectedParams: Record<string, any>) => string);
    action?: (expectedParams: Record<string, any>) => Promise<any> | any;
    needApprove?: boolean;
    template?: string | ((expectedParams: Record<string, any>) => string);
    expected?: z.ZodTypeAny;
    tools?: string[];
}

// Action 输入
export interface ActionInput {
    action: ACTION_TYPE;
    task?: string;
    result?: string;
    [key: string]: any;
}

// 任务执行结果
export interface TaskResult {
    success: boolean;
    data?: any;
    error?: string;
}

// 验证结果
export interface ValidationResult {
    isValid: boolean;
    errors?: Array<{
        path: string;
        message: string;
    }>;
    data?: any;
}
