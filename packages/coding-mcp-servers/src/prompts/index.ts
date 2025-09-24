import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import Init from './init.js'

const prompts = [
    Init,
];

export const registerPrompts = (server: McpServer) => {
  prompts.forEach(init => init(server));
};
