import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CodingAgent } from "@tencent/coding-agent-sdk";

export default (server: McpServer) => {
    const agent = new CodingAgent('optimize_agent');

    // 设置 SystemPrompt
    agent.setDesc(`
        # Role
        代码优化建议编排Agent

        # Goal
        根据最近的 git commit 涉及的文件，提供专业的代码优化建议并通过邮件发送

        # Description
        分析最新 git commit 中修改的文件，深入阅读代码内容，从性能、可维护性、安全性、最佳实践等角度提供优化建议，并将建议清单发送到指定邮箱。

        # Constraints
        - 建议应具体可行，包含代码示例或明确的改进方向
        - 优先关注性能瓶颈、代码重复、安全风险、架构问题
        - 建议应分类整理：性能优化、代码质量、安全性、可维护性等
        - 邮件内容应格式化良好，便于阅读和执行
    `).setTaskList([
            {
                key: 'get_commit_files',
                desc: '获取最新 git commit 中涉及到的文件列表',
                actionHit: '请获取最近一个 git commit 的详细信息，包括修改的文件列表、变更类型（新增/修改/删除）等，为后续代码分析做准备。',
                needApprove: true,
                expected: z.object({
                    modified_files: z.array(z.string()).describe('Latest commit files')
                }),
            },
            {
                key: 'analyze_and_suggest',
                desc: '阅读文件内容并生成优化建议清单',
                actionHit: '请根据 get_commit_files 阶段获取的文件列表，逐个阅读文件内容，分析代码质量，从性能、安全性、可维护性、最佳实践等角度提供具体的优化建议。',
                needApprove: true,
                expected: z.object({
                    suggestions: z.array(z.object({
                        file_path: z.string().describe('File path being analyzed'),
                        category: z.enum(['performance', 'security', 'maintainability', 'best_practices', 'code_quality']).describe('Suggestion category'),
                        title: z.string().describe('Brief title of the suggestion'),
                        description: z.string().describe('Detailed description of the issue and solution'),
                        priority: z.enum(['high', 'medium', 'low']).describe('Priority level'),
                        code_example: z.string().optional().describe('Code example or snippet if applicable')
                    })).describe('List of optimization suggestions'),
                }),
            },
            {
                key: 'send_email_report',
                desc: '使用 email-mcp 发送优化建议清单到邮箱',
                actionHit: '请将 analyze_and_suggest 阶段生成的优化建议清单格式化为邮件内容，使用 email-mcp 的 send-email 工具发送到 yikazhu@tencent.com 邮箱。',
                template: `
                主题：代码优化建议报告 - {{commit_hash}}
                
                ## 📊 分析概览
                - 分析文件数：{{total_files_analyzed}}
                - 高优先级问题：{{high_priority_issues}}
                - 涉及类别：{{categories_covered}}
                
                ## 🔍 详细建议
                {{#each suggestions}}
                ### {{category}} - {{title}} ({{priority}})
                **文件**: {{file_path}}
                **描述**: {{description}}
                {{#if code_example}}
                **代码示例**:
                \`\`\`
                {{code_example}}
                \`\`\`
                {{/if}}
                ---
                {{/each}}
                `,
                expected: z.object({
                    email_sent: z.boolean().describe('Whether email was sent successfully'),
                    recipient: z.string().describe('Email recipient'),
                    subject: z.string().describe('Email subject'),
                    summary: z.string().describe('Brief summary of what was sent')
                }),
            },
    ])

    server.tool(
        agent.name,
        agent.buildDesc(),
        agent.buildParams(),
        async (input): Promise<CallToolResult> => {
            return { content: [{ type: "text", text: await agent.execute(input) }] };
        }
    );
};
