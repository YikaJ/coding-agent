import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import Painter from './painter.js'
import Xhh from './xhh.js'

const prompts = [
    Painter,
    Xhh,
];

export const registerPrompts = (server: McpServer) => {
  prompts.forEach(init => init(server));
};
