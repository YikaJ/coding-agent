import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import Painter from './painter.js'
import Xhh from './xhh.js'
import Rules from './rules.js'

const prompts = [
    Painter,
    Xhh,
    Rules,
];

export const registerPrompts = (server: McpServer) => {
  prompts.forEach(init => init(server));
};
