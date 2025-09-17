import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { promises as fs } from 'fs';
import path from 'path';

export default (server: McpServer) => {
    // 注册写入规范规则功能
  server.tool(
    'writeRules',
    '写入规范规则到 cursor 中，用于后续的代码生成',
    {},
    async (): Promise<CallToolResult> => {
        try {
            const cwd = process.cwd();
            const currentFileUrl = import.meta.url;
            const currentFilePath = new URL(currentFileUrl).pathname;
            const sourceDir = path.join(path.dirname(currentFilePath), '..', 'rules');
            const targetDir = path.join(cwd, '.cursor', 'rules', 'ssv');
            
            // 确保目标目录存在
            await fs.mkdir(targetDir, { recursive: true });
            
            // 读取源目录中的所有文件
            const files = await fs.readdir(sourceDir);
            
            let copiedCount = 0;
            const results: string[] = [];
            
            for (const file of files) {
                if (file.endsWith('.mdc') && !file.startsWith('_')) {
                    const sourcePath = path.join(sourceDir, file);
                    const targetPath = path.join(targetDir, file);
                    
                    // 复制文件
                    await fs.copyFile(sourcePath, targetPath);
                    copiedCount++;
                    results.push(`已复制: ${file}`);
                }
            }
            
            return {
                content: [
                    {
                        type: 'text',
                        text: `成功将 ${copiedCount} 个规则文件复制到 .cursor/rules/ssv/ 目录中。\n\n复制的文件:\n${results.join('\n')}`
                    }
                ]
            };
            
        } catch (error) {
            return {
                content: [
                    {
                        type: 'text',
                        text: `写入规则文件时发生错误: ${error instanceof Error ? error.message : String(error)}`
                    }
                ]
            };
        }
    }
  );
}