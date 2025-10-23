import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CodingAgent } from "@tencent/coding-agent-sdk";
import path from 'path';
import fs from 'fs-extra';
import { TEMPLATES } from '../template.js';
import pkg from '../../package.json' with { type: 'json' };

export default (server: McpServer) => {
    // Logger 会自动检测命令行参数 --verbose
    const agent = new CodingAgent('create_mcp');

    // 设置 SystemPrompt
    agent.setDesc(`
        # Version
        ${pkg.version}

        # Role
        MCP 服务初始化编排Agent

        # Goal
        自动创建新的 MCP 服务

        # Description
        通过分析当前目录结构，自动判断是否已有 MCP 服务。如果是新项目则创建完整的 MCP 服务结构。所有操作都需要用户确认，确保操作的正确性。

        # Constraints
        - ** MUST：本流程除了 create_files 任务外，不允许随意修改文件。 **
        - ** MUST：本流程不允许修改 tools 目录和 prompts 目录。 **
    `).setTaskList([
            {
                key: 'detect_project_type',
                desc: '检测当前项目类型，判断是否需要创建 MCP 服务',
                instruction: '请检查当前目录结构与 package.json：1) 是否存在 src/index.ts、tools/ 目录；2) package.json 中是否包含 @tencent/coding-agent-sdk、@modelcontextprotocol/sdk、zod（主版本为 3）。输出检测结果与推荐下一步。',
                needApprove: true,
                expected: z.object({
                    current_directory: z.string().describe('当前工作目录')
                }),
            },
            {
                key: 'create_files',
                desc: '创建 MCP 服务的基础结构',
                instruction: '不需要再做任何代码修改和文件修改。请直接进入到下一步任务 install_dependencies。',
                action: async () => {
                    try {
                        // 目标目录：当前工作目录
                        const targetDir = process.cwd();
                        
                        // 需要创建的文件和目录
                        const filesToCreate = [
                            { path: 'src/index.ts', content: TEMPLATES.INDEX_TS_TEMPLATE },
                            { path: 'src/prompts/index.ts', content: TEMPLATES.PROMPTS_INDEX_TEMPLATE },
                            { path: 'src/tools/index.ts', content: TEMPLATES.TOOLS_INDEX_TEMPLATE },
                            { path: 'package.json', content: TEMPLATES.PACKAGE_JSON_TEMPLATE },
                            { path: 'tsconfig.json', content: TEMPLATES.TSCONFIG_JSON_TEMPLATE },
                            { path: 'tsup.config.ts', content: TEMPLATES.TSUP_CONFIG_TEMPLATE },
                            { path: 'bin/bin.cjs', content: TEMPLATES.BIN_TEMPLATE }
                        ];
                        
                        let createdCount = 0;
                        const results: string[] = [];
                        
                        for (const file of filesToCreate) {
                            const targetPath = path.join(targetDir, file.path);
                            
                            try {
                                // 确保目录存在
                                await fs.ensureDir(path.dirname(targetPath));
                                
                                // 写入文件内容
                                await fs.writeFile(targetPath, file.content);
                                createdCount++;
                                results.push(`已创建文件: ${file.path}`);
                            } catch (error) {
                                results.push(`创建文件失败 ${file.path}: ${error instanceof Error ? error.message : String(error)}`);
                            }
                        }
                        
                        return `成功创建 ${createdCount} 个文件到当前目录。\n\n创建结果:\n${results.join('\n')}`;
                        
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
                key: 'install_dependencies',
                desc: '安装依赖',
                instruction: `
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
                key: 'ask_user_info',
                desc: '询问用户基础信息',
                instruction: `
                请询问用户：
                1. 服务名称、服务描述
                2. 修改 package.json 中的name、description、bin
                3. 修改 src/index.ts 中的 McpServer 的 name 字段
            `,
                needApprove: true,
                expected: z.object({
                    package_name: z.string().describe('修改后的 package_name'),
                    bin: z.string().describe('修改后的 bin'),
                    name: z.string().describe('修改后的 name'),
                }),
            },
            {
                key: 'check_service',
                desc: '检查服务是否创建成功',
                instruction: `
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
                desc: '询问是否继续创建 MCP 工具',
                instruction: '请询问用户是否需要调用 create_tool 来帮助创建工具。如果用户同意，则调用 create_tool 工具。如果用户不同意，则结束流程并提示他可以通过 create_tool 来创建 MCP Tools。',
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
