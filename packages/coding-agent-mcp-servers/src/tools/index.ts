
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import init from './initMcp.js';
import createTool from './createTool.js';
export const registerTools = (server: McpServer) => {
    [init, createTool].forEach((init: any) => init(server));
};
