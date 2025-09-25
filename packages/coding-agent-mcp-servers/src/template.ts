// 模板文件内容存储
export const TEMPLATES = {
  // 工具模板
  TOOL_TEMPLATE: `import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import z from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CodingAgent } from "@tencent/coding-agent-sdk";

export default (server: McpServer) => {
    const agent = new CodingAgent('report_agent');

    // 设置 SystemPrompt
    agent.setDesc(\`
        # Role
        请补充角色

        # Goal
        请补充目标
        
        # Description
        请补充描述
        
        # Constraints
        - 请补充约束
    \`).setTaskList([
            {
                key: 'task_1',
                desc: '请补充任务描述',
                actionHit: '请补充行动提示',
                needApprove: true,
                expected: z.object({
                    result: z.string().describe('请补充期望产出')
                }),
            },
            {
                key: 'task_2',
                desc: '',
                actionHit: '请补充行动提示',
                template: '请补充模板',
                expected: z.object({
                    result: z.string().describe('请补充期望产出')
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
};`,

  // 提示词模板
  PROMPT_TEMPLATE: `import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export default (server: McpServer) => {
    server.prompt('prompt_template', '提示词模版', () => {
        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: '请补充提示词模版',
                    },
                },
            ],
        };
    });
};`,

  // 其他模板文件
  PACKAGE_JSON_TEMPLATE: `{
  "name": "your-mcp-service",
  "version": "1.0.0",
  "description": "Your MCP Service Description",
  "main": "dist/index.cjs",
  "bin": {
    "your-mcp-service": "bin/bin.cjs"
  },
  "files": [
    "dist",
    "bin"
  ],
  "scripts": {
    "build": "tsup",
    "start": "tsx src/index.ts",
    "start:dist": "node dist/index.cjs",
    "inspector": "npx @modelcontextprotocol/inspector",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "keywords": [
    "mcp",
    "your-keywords"
  ],
  "author": "",
  "license": "ISC",
  "type": "module",
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.18.0",
    "@tencent/coding-agent-sdk": "latest",
    "@types/fs-extra": "^11.0.4",
    "cheerio": "^1.1.2",
    "execa": "8",
    "fs-extra": "^11.3.2",
    "node-fetch": "^3.3.2",
    "robots-parser": "^3.0.1",
    "tsx": "^4.20.4",
    "zod": "^3.22.4"
  },
  "devDependencies": {
    "@types/jest": "^30.0.0",
    "@types/node": "^24.3.0",
    "jest": "^30.1.0",
    "rimraf": "^6.0.1",
    "ts-jest": "^29.4.1",
    "tsup": "^8.5.0",
    "typescript": "^5.9.2"
  }
}`,

  TSCONFIG_JSON_TEMPLATE: `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "node",
    "allowSyntheticDefaultImports": true,
    "esModuleInterop": true,
    "allowJs": true,
    "strict": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "declaration": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "resolveJsonModule": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}`,

  TSUP_CONFIG_TEMPLATE: `import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  outDir: 'dist',
  format: ['cjs'],
  target: 'node18',
  platform: 'node',
  bundle: true,
  splitting: false,
  sourcemap: false,
  minify: false,
  clean: true,
  dts: false,
  shims: false,
  keepNames: true,
});`,

  INDEX_TS_TEMPLATE: `import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerTools } from './tools/index.js';
import { registerPrompts } from './prompts/index.js';
import pkg from '../package.json' with { type: 'json' };
import { SetLevelRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const createServer = () => {
  const server = new McpServer({
    name: 'YOUR-MCP-SERVICE',
    version: pkg.version as string,
  }, { capabilities: { logging: {} } });

  registerTools(server);
  registerPrompts(server);
  
  return server;
}

// STDIO 模式启动函数
async function startStdioMode() {
  const mcpServer = createServer();
  const transport = new StdioServerTransport();

  // 设置日志级别处理器
  mcpServer.server.setRequestHandler(SetLevelRequestSchema, request => {
    console.log(\`--- Logging level: \${request.params.level}\`);
    return {};
  });

  await mcpServer.connect(transport);
  console.log('YOUR-MCP-SERVICE started in STDIO mode');
  
  process.on('SIGINT', async () => {
    await transport.close();
    await mcpServer.close();
    process.exit(0);
  });
}

async function main() {
  // 只支持 STDIO 模式
  await startStdioMode();
}

main().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});`,

  TOOLS_INDEX_TEMPLATE: `import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
// 在这里导入你的工具
// import yourTool from './yourTool.js';

export const registerTools = (server: McpServer) => {
    // 在这里注册你的工具
    // yourTool(server);
};`,

  PROMPTS_INDEX_TEMPLATE: `import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
// 在这里导入你的提示词
// import yourPrompt from './yourPrompt.js';

export const registerPrompts = (server: McpServer) => {
    // 在这里注册你的提示词
    // yourPrompt(server);
};`,

  BIN_TEMPLATE: `#!/usr/bin/env node
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const distPath = join(__dirname, '..', 'dist', 'index.cjs');

const child = spawn('node', [distPath], {
  stdio: 'inherit',
  cwd: process.cwd()
});

child.on('error', (error) => {
  console.error('Failed to start MCP server:', error);
  process.exit(1);
});

child.on('close', (code) => {
  process.exit(code || 0);
});`
} as const;
