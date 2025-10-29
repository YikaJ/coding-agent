import { Task } from './Task.js';
import { MemoryContent } from './types.js';

/**
 * 提示词构建器 - 统一管理所有 Prompt
 */
export class PromptBuilder {
    constructor() {}
    
    /**
     * 参数描述文本 - 统一管理
     */
    static readonly PARAM_DESCRIPTIONS = {
        ACTION: 'Current action: execute_task | get_memory | submit_and_next | get_status | resume_from_snapshot',
        TASK: 'Task key; for execute_task defaults to first task, for submit_and_next defaults to current task',
        RESULT: 'Only for submit_and_next: structured output produced by the upper Agent per instruction and expected, MUST be a JSON string'
    };
    
    /**
     * 构建系统描述文档
     * @param systemDescription 系统描述内容
     * @param taskDescriptions 任务列表描述
     * @returns 完整的系统描述文档
     */
    buildSystemDesc(systemDescription: string, taskDescriptions: string): string {
        return `
        ${systemDescription}

        # Core Guidelines
        - This MCP Tool provides orchestration/contract layer - it outputs action instructions but doesn't execute them directly.
        - Execute tasks step by step, starting from the first available task.
        - Follow the contextualGuidance provided in each response for specific next steps.
        - All detailed parameter explanations and rules will be provided dynamically in each MCP response.

        # CRITICAL: Approval Flow Management
        - Approval flow occurs before proceeding to the next task, not immediately when you see needApprove=true.
        - Two scenarios trigger approval:
          1. Task has needApprove=true but NO expected → approval required immediately after task execution
          2. Task has needApprove=true AND expected → approval required after successful validation
        - When approval is triggered, you MUST STOP and wait for explicit user approval.
        - Approval is granted by any positive response: "通过"/"继续"/"好的"/"同意"/"OK"/"Yes"/"approve"/"confirm" etc.
        - Rejection is indicated by: "拒绝"/"reject"/"no"/"cancel" etc.
        - Do NOT proceed to the next task without receiving clear approval.
        - The approval is a mandatory workflow control point before task transition.

        # Tasks
        ${taskDescriptions}
        `;
    }
    
    /**
     * 构建任务执行提示词
     * @param task 任务对象
     * @param expectedParams 之前任务的校验结果，用于函数模板
     * @param actionResult action 函数的执行结果（如果有）
     * @returns 完整的执行提示词
     */
    build(task: Task, expectedParams: Record<string, any>, actionResult?: any, actionError?: { message: string; stack?: string }, logPath?: string): string {
        const guidance = this.createGuidance(task, actionResult, actionError);
        
        // 选择模板
        let prompt = '';
        if (task.hasTemplate()) {
            prompt = this.buildWithTemplate(task, guidance, expectedParams);
        } else if (task.requiresApproval()) {
            prompt = this.buildWithApproval(task, guidance, expectedParams);
        } else {
            prompt = this.buildDefault(task, guidance, expectedParams);
        }

        // 当存在 actionError 时，在顶部追加错误信息区块
        if (actionError) {
            prompt = this.buildActionErrorSection(actionError, logPath) + '\n' + prompt;
        }

        // 添加 Memory Context（如果存在）
        if (expectedParams._memory && Object.keys(expectedParams._memory).length > 0) {
            prompt += this.buildMemoryContext(expectedParams._memory);
        }

        return prompt;
    }

    /**
     * 创建执行指引
     * @param task 任务对象
     * @param actionResult action 函数的执行结果（如果有）
     * @returns 格式化的执行指引文本
     */
    private createGuidance(task: Task, actionResult?: any, actionError?: { message: string; stack?: string }): string {
        const guidanceSteps = this.buildGuidanceSteps(task, actionResult, actionError);
        
        return [
            '# EXECUTION GUIDANCE:',
            ...guidanceSteps,
            '',
            'IMPORTANT: Do not proceed to next task without completing all required steps!'
        ].join('\n');
    }

    /**
     * 构建指导步骤
     * 
     * 根据任务的不同特性动态生成执行指导步骤，步骤按逻辑顺序排列：
     * 1. 基础执行步骤（始终存在）
     * 2. 模板相关步骤（当任务有模板时）
     * 3. 验证相关步骤（当任务需要验证时）
     * 4. 审批相关步骤（当任务需要审批时）
     * 
     * 步骤编号使用 stepNumber++ 自动递增，确保连续性和一致性。
     * 
     * @param task 任务对象，包含任务配置和特性信息
     * @param actionResult action 函数的执行结果（如果有）
     * @returns 格式化的步骤列表，每个步骤都有序号
     */
    private buildGuidanceSteps(task: Task, actionResult?: any, actionError?: { message: string; stack?: string }): string[] {
        const steps: string[] = [];
        let stepNumber = 1;

        // ===== Action 执行状态说明 =====
        if (actionError !== undefined) {
            steps.push(`${stepNumber++}. ❌ Action failed and the task has been marked as FAILED. Do NOT advance.`);
            steps.push(`${stepNumber++}. Inspect the error details above and check logs, then fix and re-run action=execute_task.`);
        } else if (actionResult !== undefined) {
            // action 已经执行完毕
            steps.push(`${stepNumber++}. ⚠️ IMPORTANT: The action function has been automatically executed. The instruction describes what was done, and actionResult contains the execution result.`);
            steps.push(`${stepNumber++}. Review the actionResult to understand what files/resources were created or modified`);
            steps.push(`${stepNumber++}. Based on the actionResult, collect or generate data that matches the expected schema`);
        } else {
            // 没有 action 或 action 没有返回值
            // ===== 基础执行步骤 =====
            // 所有任务都必须执行的基础步骤
            steps.push(`${stepNumber++}. Execute the instruction to collect data that matches the expected schema`);
        }

        // ===== 模板相关步骤 =====
        // 当任务配置了模板时，添加模板相关的指导步骤
        if (task.hasTemplate()) {
            // 模板使用指导
            steps.push(`${stepNumber++}. Follow the template provided in the response data exactly - treat it as a reference implementation`);
            steps.push(`${stepNumber++}. Replace only placeholders with task-specific data`);
            
        }

        // ===== 提交和推进相关步骤 =====
        // 所有任务都必须调用 submit_and_next 来推进流程
        if (actionError !== undefined) {
            // 失败状态下禁止推进
            steps.push(`${stepNumber++}. DO NOT call submit_and_next while task is FAILED. Fix the issue and re-run execute_task.`);
        } else if (task.isValidationRequired()) {
            // 有验证要求的任务
            steps.push(`${stepNumber++}. MUST call action=submit_and_next with your structured result`);
            steps.push(`${stepNumber++}. Your result must conform to the expected schema structure provided`);
        } else {
            // 无验证要求的任务（直通模式）
            steps.push(`${stepNumber++}. MUST call action=submit_and_next with your result (validation will be bypassed)`);
            steps.push(`${stepNumber++}. You can submit any result or empty object {} - it will be accepted and passed through`);
        }

        // ===== 审批相关步骤 =====
        // 当任务需要用户审批时，添加审批相关的指导步骤
        if (task.requiresApproval()) {
            if (task.isValidationRequired()) {
                // 有验证的审批：先验证，后审批
                steps.push(`${stepNumber++}. After successful validation, wait for user approval before proceeding`);
            } else {
                // 无验证的审批：直接审批
                steps.push(`${stepNumber++}. This task requires immediate approval after execution`);
                steps.push(`${stepNumber++}. Wait for user approval - any positive response (通过/继续/好的/同意/OK/Yes/approve/confirm) grants approval`);
            }
        }

        return steps;
    }

    /**
     * 构建 Action 错误区块
     */
    private buildActionErrorSection(actionError: { message: string; stack?: string }, logPath?: string): string {
        const lines: string[] = [];
        lines.push('# ACTION ERROR');
        lines.push('The action execution failed. Please fix the issue before proceeding.');
        lines.push('');
        lines.push('## Error Summary');
        lines.push('```');
        lines.push(actionError.message);
        lines.push('```');
        if (actionError.stack) {
            lines.push('## Error Stack (optional)');
            lines.push('```');
            lines.push(actionError.stack);
            lines.push('```');
        }
        if (logPath) {
            lines.push('## Log File');
            lines.push('```');
            lines.push(logPath);
            lines.push('```');
        }
        lines.push('');
        lines.push('Next steps:');
        lines.push('- Review the log file and fix the root cause');
        lines.push('- Re-run with action=execute_task for this task');
        return lines.join('\n');
    }

    /**
     * 构建默认提示词
     * @param task 任务对象
     * @param guidance 执行指引
     * @param expectedParams 之前任务的校验结果
     * @returns 默认类型的提示词
     */
    private buildDefault(task: Task, guidance: string, expectedParams: Record<string, any>): string {
        return this.buildPrompt(task, guidance, {
            title: 'TASK EXECUTION',
            hasTemplate: false,
            hasApproval: false
        }, expectedParams);
    }

    /**
     * 构建带模板的提示词
     * @param task 任务对象
     * @param guidance 执行指引
     * @param expectedParams 之前任务的校验结果
     * @returns 带模板的提示词
     */
    private buildWithTemplate(task: Task, guidance: string, expectedParams: Record<string, any>): string {
        return this.buildPrompt(task, guidance, {
            title: 'TASK EXECUTION WITH TEMPLATE',
            hasTemplate: true,
            hasApproval: false
        }, expectedParams);
    }

    /**
     * 构建需要审批的提示词
     * @param task 任务对象
     * @param guidance 执行指引
     * @param expectedParams 之前任务的校验结果
     * @returns 需要审批的提示词
     */
    private buildWithApproval(task: Task, guidance: string, expectedParams: Record<string, any>): string {
        return this.buildPrompt(task, guidance, {
            title: 'TASK EXECUTION (APPROVAL REQUIRED)',
            hasTemplate: false,
            hasApproval: true
        }, expectedParams);
    }

    /**
     * 构建完整的提示词
     * @param task 任务对象
     * @param guidance 执行指引
     * @param options 构建选项
     * @param options.title 提示词标题
     * @param options.hasTemplate 是否包含模板
     * @param options.hasApproval 是否需要审批
     * @param expectedParams 之前任务的校验结果
     * @returns 完整的提示词文本
     */
    private buildPrompt(task: Task, guidance: string, options: {
        title: string;
        hasTemplate: boolean;
        hasApproval: boolean;
    }, expectedParams: Record<string, any>): string {
        const dataStructure = this.buildDataStructure(task, options.hasTemplate, expectedParams);
        const actionInstructions = 'Please refer to the \'instruction\' field in the response data for detailed instructions.';
        const templateRef = options.hasTemplate 
            ? '\n## Template Reference:\nPlease refer to the \'template\' field in the response data for the complete template content.\n'
            : '';
        const approvalWarning = options.hasApproval
            ? '\n⚠️ **IMPORTANT**: This task requires user approval before proceeding to the next task.\n'
            : '';


        return `
# ${options.title}

${dataStructure}

## Action Instructions:
${actionInstructions}${templateRef}${approvalWarning}${guidance}
        `;
    }

    /**
     * 构建数据结构说明
     * @param task 任务对象
     * @param hasTemplate 是否包含模板字段
     * @param expectedParams 之前任务的校验结果
     * @returns 数据结构说明文本
     */
    private buildDataStructure(task: Task, hasTemplate: boolean, expectedParams: Record<string, any>): string {
        const templateField = hasTemplate 
            ? '- **template**: Complete template content to follow as reference implementation\n'
            : '';

        // 直接调用 task.getDescription，内部会处理函数和字符串逻辑
        const taskDesc = task.getDescription(expectedParams);

        return `## Response Data Structure:
- **currentTask**: Current task identifier (${task.key})
- **desc**: Task description (${taskDesc})
- **instruction**: Detailed action instructions to execute${templateField}- **needApprove**: Whether this task requires user approval (${task.requiresApproval()})
- **expected**: Validation schema for the expected result (if applicable)
- **prompt**: This guidance text`;
    }

    /**
     * 构建 Memory Context 区域
     * @param memories Memory 内容映射
     * @returns Memory Context 文本
     */
    private buildMemoryContext(memories: Record<string, MemoryContent>): string {
        const memoryEntries = Object.entries(memories);
        
        if (memoryEntries.length === 0) {
            return '';
        }

        const memoryText = memoryEntries.map(([key, memory]) => {
            return `### Memory: ${key}

**Task Information:**
- Key: ${memory.taskKey}
- Description: ${memory.description}
- Executed At: ${memory.executedAt}
- Status: ${memory.status}

**Execution Result:**
\`\`\`json
${JSON.stringify(memory.result, null, 2)}
\`\`\`

**Action Instructions:**
\`\`\`
${memory.instruction || memory.actionHit}
\`\`\`
`;
        }).join('\n\n');

        return `\n\n---

# 📝 Memory Context

The following memories from previous tasks are available for reference:

${memoryText}

**Note:** You can access memory data in your functions via \`params._memory.${memoryEntries[0][0]}\`
`;
    }
}
