
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import report from './report.js';
import think from './think.js';
import optimize from './optimize.js';
import init from './init.js';
export const registerTools = (server: McpServer) => {
    [think, report, optimize, init].forEach((init: any) => init(server));
};
