import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { promises as fs } from 'fs';
import path from 'path';

export default (server: McpServer) => {
    server.prompt('写入需求文档', '通过需求文档，生成设计文档和实施计划', async () => {
        const currentFileUrl = import.meta.url;
        const currentFilePath = new URL(currentFileUrl).pathname;
        const specPath = path.join(path.dirname(currentFilePath), '..', 'rules', '_spec.mdc');
        const specContent = await fs.readFile(specPath, 'utf-8');

        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: specContent
                    },
                },
            ],
        };
    });
}