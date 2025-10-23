import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CodingAgent } from "@tencent/coding-agent-sdk";
import { TEMPLATES } from '../template.js';
import SDK_DOCS from '../docs/SDK.js';
import pkg from '../../package.json' with { type: 'json' };

export default (server: McpServer) => {
    // Logger 会自动检测命令行参数 --verbose
    const agent = new CodingAgent('create_tool');

    agent.setDesc(`
        # Version
        ${pkg.version}

        # Role
        MCP 服务工具创建编排Agent

        # Goal
        在现有 MCP 服务中创建并注册一个新的工具
    `).setTaskList([
        {
            key: 'collect_tool_info',
            desc: '收集新工具的基本信息',
            instruction: `
            请向用户询问：工具目的和目标。再从用户的回答里自动生成工具名/工具描述。
            `,
            needApprove: true,
            expected: z.object({
                tool_name: z.string().min(1).describe('工具英文名，用作文件名和 agent 名字'),
                tool_desc: z.string().min(1).describe('工具中文描述')
            })
        },
        {
            key: 'load_sdk_docs',
            desc: '加载 SDK 文档',
            instruction: '以下是 SDK 文档：\n' + SDK_DOCS,
            needApprove: false
        },
        {
            key: 'generate_task_list',
            desc: '收集新工具的任务列表',
            instruction: `
            请向用户询问：任务列表，并从任务描述里自动生成任务的 key、desc、instruction、needApprove、expected schema。
            一个任务一个任务的引导用户创建，每次创建完后询问用户是否创建完毕。
            直到创建完毕后，再进行下一步。
            `,
            needApprove: true,
            template: TEMPLATES.TOOL_TEMPLATE,
            expected: z.object({
                task_list: z.array(z.object({
                    key: z.string(),
                    desc: z.string(),
                    instruction: z.string().optional(),
                    needApprove: z.boolean().optional(),
                    expected: z.string().describe('基于 zod 的 expected schema 文本').optional()
                })).min(1).describe('任务配置列表')
            })
        },
        {
            key: 'register_tool',
            desc: '生成工具文件并注册该工具',
            instruction: `
            1. 请在 tools 目录下生成以工具名命名的 .ts 文件，内容参考基于 template 模版进行工具初始化
            2. 请修改 src/tools/index.ts：新增对上述工具文件的 import，并在 registerTools 中加入到初始化数组。
            `,
            template: TEMPLATES.TOOL_TEMPLATE,
            expected: z.object({
                tool_file_name: z.string().describe('工具文件名')
            })
        },
        {
            key: 'validate_build',
            desc: '验证工具是否创建成功',
            instruction: `
            1. 请运行项目的 build 命令（pnpm build）以验证新增工具可编译。
            2. 请运行项目的 start 命令（pnpm start）以验证新增工具可启动。
            `,
            expected: z.object({
                is_success: z.boolean().describe('是否成功创建工具')
            })
        }
    ]);

    server.tool(
        agent.name,
        agent.buildDesc(),
        agent.buildParams(),
        async (input: any): Promise<CallToolResult> => {
            return { content: [{ type: "text", text: await agent.execute(input) }] };
        }
    );
};


