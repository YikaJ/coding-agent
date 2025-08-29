import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import Painter from './painter.js'
import Xhh from './xhh.js'
import Rules from './rules.js'
import Spec from './spec.js'

const prompts = [
    Painter,
    Xhh,
    Rules,
    Spec,
];

export const registerPrompts = (server: McpServer) => {
  prompts.forEach(init => init(server));
};
