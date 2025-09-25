import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export default (server: McpServer) => {
    server.prompt('写入规则', '写入规则到 cursor 中，用于后续的代码生成', () => {
        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: '请使用 tools:writeRules 写入规则到 `.cursor/rules/ssv/**.mdc` 中，用于后续的代码生成',
                    },
                },
            ],
        };
    });
}