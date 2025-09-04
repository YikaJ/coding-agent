
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import rules from './rules.js'; 
import agent from './agent.js';
import think from './think.js';
import spec from './spec.js';

export const registerTools = (server: McpServer) => {
    [rules, agent, think, spec].forEach((init: any) => init(server));
};
