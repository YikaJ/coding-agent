import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerTools } from './tools/index.js';
import { registerPrompts } from './prompts/index.js';
import pkg from '../package.json' with { type: 'json' };
import { SetLevelRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

// 配置命令行参数
function configureArgs() {
  return yargs(hideBin(process.argv))
    .option('cursor-api-key', {
      type: 'string',
      description: 'Cursor API key for authentication',
      demandOption: false,
      alias: 'k'
    })
    .help('h')
    .alias('h', 'help')
    .version('version', pkg.version)
    .alias('version', 'V')
    .epilog('For more information, wechat to yika')
    .parseSync();
}

// 设置环境变量
function setupEnvironment() {
  const argv = configureArgs();
  
  if (argv['cursor-api-key']) {
    process.env.CURSOR_API_KEY = argv['cursor-api-key'];
    console.log('✅ Cursor API key has been set from command line arguments');
  }
}

const createServer = () => {
  const server = new McpServer({
    name: 'SSV-FE-MCP-SERVERS',
    version: pkg.version as string,
  }, { capabilities: { logging: {} } });

  registerTools(server);
  registerPrompts(server);
  return server;
}

async function main() {
  setupEnvironment();
  const mcpServer = createServer();
  const transport = new StdioServerTransport();

  mcpServer.server.setRequestHandler(SetLevelRequestSchema, request => {
      console.log(`--- Logging level: ${request.params.level}`);
      return {};
  });

  await mcpServer.connect(transport);
  console.log('SSV-FE-MCP-SERVERS started');
  process.on('SIGINT', async () => {
    await transport.close();
    await mcpServer.close();
    process.exit(0);
  });
}

main();