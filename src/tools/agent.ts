import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { generateCodeReviewer } from "../agents/codeReviewer.js";
import z from "zod";

export default (server: McpServer) => {
    server.tool(
        'agent_code_reviewer',
        '运行代码审查 agent',
        {
            requirements: z.string().describe('用户这次要使用 codeReviewer 的需求')
        },
        async (params: { requirements: string }): Promise<CallToolResult> => {
            return {
                content: [
                    {
                        type: 'text',
                        text: generateCodeReviewer(params.requirements)
                    }
                ]
            };
        }
    );
};