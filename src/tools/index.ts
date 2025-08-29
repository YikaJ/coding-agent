
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import rules from './rules.js';

export const registerTools = (server: McpServer) => {
    [rules].forEach((init: any) => init(server));
};
