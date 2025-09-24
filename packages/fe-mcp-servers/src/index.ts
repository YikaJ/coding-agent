import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerTools } from './tools/index.js';
import { registerPrompts } from './prompts/index.js';
import pkg from '../package.json' with { type: 'json' };
import { SetLevelRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const createServer = () => {
  const server = new McpServer({
    name: 'SSV-FE-MCP-SERVERS',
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
    console.log(`--- Logging level: ${request.params.level}`);
    return {};
  });

  await mcpServer.connect(transport);
  console.log('SSV-FE-MCP-SERVERS started in STDIO mode');
  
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
});