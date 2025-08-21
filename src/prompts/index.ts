import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import Painter from './painter.js'

const prompts = [
    Painter
];

export const registerPrompts = (server: McpServer) => {
  prompts.forEach(init => init(server));
};
