
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import report from './report.js';
import think from './think.js';
export const registerTools = (server: McpServer) => {
    [think, report].forEach((init: any) => init(server));
};
