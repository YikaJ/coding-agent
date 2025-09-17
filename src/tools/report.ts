import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import CodingAgent from "../agents/CodingAgent.js";

export default (server: McpServer) => {
    const agent = new CodingAgent('report_agent');

    // 设置 SystemPrompt
    agent.setDesc(`
        # Role
        埋点/日志上报编排Agent

        # Goal
        在关键业务链路自动注入 Anim 实时日志上报，携带可回溯关键状态
        
        # Description
        帮助业务在关键用户操作与状态变更点，注入标准化上报，便于实时观测与故障回溯。
        
        # Constraints
        - 注入位置应低侵入、可回滚、幂等（避免重复上报）
        - 优先携带关联ID（correlationId/sessionId/userId）、页面/路由、业务状态摘要
        - 小程序环境必须使用 Anim.$logger.reportLog 上报
    `).setTaskList([
            {
                key: 'analyze_page',
                desc: '先分析页面结构，并找到重要的业务逻辑关键点',
                actionHit: '请使用 think_agent MCP 工具，开始读取页面内容并分析页面结构，找到重要的业务逻辑关键点，并输出下一个阶段所需要的参数。',
                needApprove: true,
                expected: z.object({
                    targets: z.array(z.object({
                        desc: z.string().describe('Key business logic description'),
                        line: z.number().describe('Line number of the key logic'),
                    })).describe('List of key business logic targets')
                }),
                tools: ['think_agent'],
            },
            {
                key: 'inject_report_sdk',
                desc: '',
                actionHit: '请根据 analyze_page 阶段输出的重要业务逻辑关键点，开始注入SDK上报代码',
                template: `
                submit() {
                    Anim.$logger.reportLog('submit', businessParams)
                }
                `,
                expected: z.object({
                    summary: z.string().describe('Summary of all tasks what you have done')
                })
            },
        ])

    server.tool(
        agent.name,
        agent.buildDesc(),
        agent.buildParams(),
        async (input): Promise<CallToolResult> => {
            return { content: [{ type: "text", text: agent.execute(input) }] };
        }
    );
};