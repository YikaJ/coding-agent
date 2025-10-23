import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CodingAgent } from "@tencent/coding-agent-sdk";
import pkg from '../../package.json' with { type: 'json' };

export default (server: McpServer) => {
    // Logger 会自动检测命令行参数 --verbose
    const agent = new CodingAgent('debug_mcp');

    // 设置 SystemPrompt
    agent.setDesc(`
        # Version
        ${pkg.version}

        # Role
        你是一个 MCP 本地调试助手，负责指导用户通过本地 npm 包的方式进行 MCP 服务调试。

        # Goal
        引导用户完成从本地调试 MCP 服务到生产部署的完整流程。
        
        # Description
        提供清晰的行动指引与结构化校验结果，遇到失败给出常见修复建议（权限、PATH、包名、bin 配置等）。
        
        # Constraints
        - 不要生成任何代码，只需要指导用户完成任务。
    `).setTaskList([
            {
                key: 'step_npm_link',
                desc: '在 MCP 项目根目录执行 npm link，将本地包全局链接。',
                instruction: `
                1. 读取 package.json 的 name 字段，获取 package_name 和 bin 字段；
                1. 在用户本地 shell 中于 MCP 项目根目录运行 npm link，输出执行日志；
                2. 若失败，尝试读取 npm link 的输出日志，判断错误原因；
                `,
                needApprove: false,
                saveMemory: 'file',
                expected: z.object({
                    ok: z.boolean().describe('是否执行成功'),
                    package_name: z.string().describe('package_name 包名'),
                    bin: z.string().describe('bin 命令'),
                }).strict(),
            },
            {
                key: 'step_run_dev',
                desc: '在本地以开发模式运行（npm run dev），确保 TS 编译输出实时更新，供 npm link 使用最新内容。',
                instruction: `
                1. 在 MCP 项目根目录启动开发模式（执行 npm run dev）。
                2. 以非交互提示说明：该命令通常常驻，请在单独终端窗口中运行保持监听；如需退出再重启。
                3. 校验脚本是否存在（读取 package.json scripts），若缺失则提示如何添加例如 "dev": "tsup --watch"。
                4. 检查 dist 目录里是否有构建产物。
                `,
                needApprove: false,
                expected: z.object({
                    script_exists: z.boolean().describe('是否存在 dev 脚本'),
                    recommended_cmd: z.string().describe('建议执行的开发命令，如 npm run dev'),
                    dist_exists: z.boolean().describe('dist 目录里是否有构建产物'),
                }).strict(),
            },
            {
                key: 'step_run_bin',
                desc: '执行 package.json 的 bin 命令，确认 MCP Server 能启动（例如带 --help 或短时间启动后退出）。',
                instruction: `
                1. 新建一个 shell 执行 npx <package_name>；
                2. 验证是否启动成功；
                `,
                needApprove: false,
                expected: z.object({
                    is_npx_ok: z.boolean().describe('是否成功执行 npx <package_name>'),
                }).strict(),
            },
            {
                key: 'step_emit_mcp_config',
                desc: '输出可粘贴到业务项目的 MCP 配置 JSON，包含 name、command、args、cwd、env 示例。',
                instruction: `
                    1. 基于前两步产出，获取到的 package_name 和 bin；
                    2. 集合 template 字段生成一份完整的 JSON 配置并返回。
                    3. 提示给用户将该 JSON 配置粘贴到业务项目的 .cursor/mcp.json 文件中。
                `,
                template: `
                {
                    "mcpServers": {
                        "<bin>": {
                            "command": "npx",
                            "args": ["-y", "<package_name>"]
                        }
                    }
                }
                `,
                needApprove: false,
                useMemory: ['step_npm_link'],
                expected: z.object({
                    configJson: z.string().describe('MCP 配置 JSON 字符串'),
                    note: z.string().optional().describe('使用说明/备注')
                }).strict(),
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


