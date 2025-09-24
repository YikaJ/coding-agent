import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CodingAgent } from "@tencent/coding-agent-sdk";

export default (server: McpServer) => {
    const agent = new CodingAgent('report_agent');

    // 设置 SystemPrompt
    agent.setDesc(`
        # Role
        请补充角色

        # Goal
        请补充目标
        
        # Description
        请补充描述
        
        # Constraints
        - 请补充约束
    `).setTaskList([
            {
                key: 'task_1',
                desc: '请补充任务描述',
                actionHit: '请补充行动提示',
                needApprove: true,
                expected: z.object({
                    result: z.string().describe('请补充期望产出')
                }),
            },
            {
                key: 'task_2',
                desc: '',
                actionHit: '请补充行动提示',
                template: '请补充模板',
                expected: z.object({
                    result: z.string().describe('请补充期望产出')
                }),
            },
        ])

    server.tool(
        agent.name,
        agent.buildDesc(),
        agent.buildParams(),
        async (input: any): Promise<CallToolResult> => {
            return { content: [{ type: "text", text: await agent.execute(input) }] };
        }
    );
};