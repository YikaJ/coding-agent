import { Task } from './Task.js';

/**
 * 提示词构建器 - 统一管理所有 Prompt
 */
export class PromptBuilder {
    
    /**
     * 参数描述文本 - 统一管理
     */
    static readonly PARAM_DESCRIPTIONS = {
        ACTION: 'Current action: execute_task | get_memory | validate_submit_result | get_status',
        TASK: 'Task key; for execute_task defaults to first task, for validate_submit_result defaults to current task',
        RESULT: 'Only for validate_submit_result: structured output produced by the upper Agent per actionHit and expected, MUST be a JSON string'
    };
    
    /**
     * 构建系统描述文档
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
    
    build(task: Task, context: any = {}): string {
        const guidance = this.createGuidance(task);
        
        // 选择模板
        if (task.hasTemplate()) {
            return this.buildWithTemplate(task, guidance, context);
        } else if (task.requiresApproval()) {
            return this.buildWithApproval(task, guidance, context);
        } else {
            return this.buildDefault(task, guidance, context);
        }
    }

    private createGuidance(task: Task): string {
        const guidance: string[] = [];

        guidance.push('# EXECUTION GUIDANCE:');
        guidance.push('1. Execute the actionHit to collect data that matches the expected schema');

        if (task.hasTemplate()) {
            guidance.push('2. Follow the provided template exactly - treat it as a reference implementation');
            guidance.push('3. Replace only placeholders with task-specific data');
        }

        if (task.isValidationRequired()) {
            guidance.push('4. MUST call action=validate_submit_result with your structured result');
            guidance.push('5. Your result must conform to the expected schema structure provided');
        }

        if (task.requiresApproval()) {
            if (task.isValidationRequired()) {
                guidance.push('6. After successful validation, wait for user approval before proceeding');
            } else {
                guidance.push('4. This task requires immediate approval after execution');
                guidance.push('5. Wait for user approval - any positive response (通过/继续/好的/同意/OK/Yes/approve/confirm) grants approval');
            }
        }

        guidance.push('');
        guidance.push('IMPORTANT: Do not proceed to next task without completing all required steps!');

        return guidance.join('\n');
    }

    private buildDefault(task: Task, guidance: string, context: any): string {
        return `
# TASK EXECUTION

## Task: ${task.key}
${task.description}

## Action Instructions:
${task.getActionHit()}

${guidance}
        `;
    }

    private buildWithTemplate(task: Task, guidance: string, context: any): string {
        return `
# TASK EXECUTION WITH TEMPLATE

## Task: ${task.key}
${task.description}

## Action Instructions:
${task.getActionHit()}

## Template to Follow:
\`\`\`
${task.getTemplate()}
\`\`\`

${guidance}
        `;
    }

    private buildWithApproval(task: Task, guidance: string, context: any): string {
        return `
# TASK EXECUTION (APPROVAL REQUIRED)

## Task: ${task.key}
${task.description}

## Action Instructions:
${task.getActionHit()}

⚠️ **IMPORTANT**: This task requires user approval before proceeding to the next task.

${guidance}
        `;
    }
}
