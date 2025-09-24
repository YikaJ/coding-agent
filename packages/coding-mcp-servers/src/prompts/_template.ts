import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export default (server: McpServer) => {
    server.prompt('prompt_template', '提示词模版', () => {
        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: '请补充提示词模版',
                    },
                },
            ],
        };
    });
}