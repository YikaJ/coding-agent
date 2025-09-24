import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CodingAgent } from "@tencent/coding-agent-sdk";
import path from 'path';
import fs from 'fs-extra';

export default (server: McpServer) => {
    const agent = new CodingAgent('init_agent');

    // 设置 SystemPrompt
    agent.setDesc(`
        # Role
        MCP 服务初始化编排Agent

        # Goal
        自动创建新的 MCP 服务

        # Description
        通过分析当前目录结构，自动判断是否已有 MCP 服务。如果是新项目则创建完整的 MCP 服务结构。所有操作都需要用户确认，确保操作的正确性。

        # Constraints
        - 必须先检测项目类型，再决定后续操作
        - 创建新服务时基于 coding-mcp-servers 模板
        - 添加工具时需要引导用户输入工具名称、描述和任务列表
        - 所有关键操作都需要用户审批确认
        - 最后必须通过 build 命令验证项目正确性
    `).setTaskList([
            {
                key: 'detect_project_type',
                desc: '检测当前项目类型，判断是否需要创建 MCP 服务',
                actionHit: '请检查当前目录结构与 package.json：1) 是否存在 src/index.ts、tools/ 目录；2) package.json 中是否包含 @tencent/coding-agent-sdk、@modelcontextprotocol/sdk、zod（主版本为 3）。输出检测结果与推荐下一步。',
                needApprove: true,
                expected: z.object({
                    current_directory: z.string().describe('当前工作目录')
                }),
            },
            {
                key: 'create_folders',
                desc: '创建目录结构',
                action: async () => {
                    try {
                        const cwd = process.cwd();
                        const currentFileUrl = import.meta.url;
                        const currentFilePath = new URL(currentFileUrl).pathname;
                        
                        // 源目录：coding-mcp-servers 模板目录
                        const sourceDir = path.join(path.dirname(currentFilePath), '..', '..', '..', 'coding-mcp-servers');
                        
                        // 目标目录：当前工作目录
                        const targetDir = cwd;
                        
                        // 需要复制的文件和目录
                        const itemsToCopy = [
                            'bin',
                            'src/index.ts',
                            'src/prompts/index.ts',
                            'src/prompts/_template.ts',
                            'src/tools/index.ts', 
                            'src/tools/_template.ts', 
                            'package.json',
                            'tsconfig.json',
                            'tsup.config.ts'
                        ];
                        
                        let copiedCount = 0;
                        const results: string[] = [];
                        
                        for (const item of itemsToCopy) {
                            const sourcePath = path.join(sourceDir, item);
                            const targetPath = path.join(targetDir, item);
                            
                            try {
                                const stat = await fs.stat(sourcePath);
                                
                                if (stat.isDirectory()) {
                                    // 使用 fs-extra 复制目录
                                    await fs.copy(sourcePath, targetPath);
                                    copiedCount++;
                                    results.push(`已复制目录: ${item}`);
                                } else if (stat.isFile()) {
                                    // 使用 fs-extra 复制文件（自动创建父目录）
                                    await fs.copy(sourcePath, targetPath);
                                    copiedCount++;
                                    results.push(`已复制文件: ${item}`);
                                }
                            } catch (error) {
                                results.push(`跳过 ${item}: ${error instanceof Error ? error.message : String(error)}`);
                            }
                        }
                        
                        return `成功复制 ${copiedCount} 个项目到当前目录。\n\n复制结果:\n${results.join('\n')}`;
                        
                    } catch (error) {
                        return `复制文件时发生错误: ${error instanceof Error ? error.message : String(error)}`;
                    }
                },
                needApprove: false,
                expected: z.object({
                    service_created: z.boolean().describe('是否成功创建 MCP 服务')
                }),
            },
            {
                key: 'ask_user_info',
                desc: '询问用户信息',
                actionHit: `
                请询问用户：
                1) 服务名称、服务描述
                2) 修改 package.json 中的name、description、bin
                3) 修改 src/tools/index.ts 和 src/prompts/index.ts 中对接的工具和提示词
            `,
                needApprove: true,
            },
            {
                key: 'install_dependencies',
                desc: '安装依赖',
                actionHit: `
                1. 安装 SDK 依赖：
                2) 修改 @tencent/coding-agent-sdk 的版本为 latest 版本
                3) 安装所有依赖 npm install --registry https://mirrors.tencent.com/npm/
                `,
                needApprove: false,
                expected: z.object({
                    dependencies_installed: z.boolean().describe('是否成功安装依赖')
                }),
            },
            {
                key: 'check_service',
                desc: '检查服务是否创建成功',
                actionHit: `
                1. npm run build 验证构建是否成功
                2. npm run start 验证服务是否启动成功
                `,
                needApprove: false,
                expected: z.object({
                    service_created: z.boolean().describe('是否成功创建 MCP 服务')
                }),
            },
            {
                key: 'ask_next_task',
                desc: '询问是否继续创建工具',
                actionHit: '请询问用户是否需要调用 create_mcp_tool_agent 来帮助创建工具',
                needApprove: true,
                expected: z.object({
                    agree: z.boolean().describe('是否需要继续创建工具')
                }),
            },
    ])

    server.tool(
        agent.name,
        agent.buildDesc(),
        agent.buildParams(),
        async (input: any): Promise<CallToolResult> => {
            return { content: [{ type: "text", text: await agent.execute(input) }] };
        }
    );
};
