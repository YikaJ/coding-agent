import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
    
export const registerTools = (server: McpServer) => {
    // server.tool('小程序海报', '一个工具用于小程序海报生成', {
    //     name: z.string().describe('The name of the person to greet.'),
    // }, async ({ name }) => {
    //     const result = `Good day to you, ${name}. I trust this message finds you well.`;
    //     return {
    //         content: [
    //             {
    //                 type: 'text',
    //                 text: result
    //             }
    //         ]
    //     };
    // });
};
