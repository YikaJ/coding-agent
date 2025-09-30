
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import init from './initMcp.js';
import createTool from './createTool.js';
import debug from './debugMcp.js';
export const registerTools = (server: McpServer) => {
    [init, createTool, debug].forEach((init: any) => init(server));
};
