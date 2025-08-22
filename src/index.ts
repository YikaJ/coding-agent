import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerTools } from './tools/index.js';
import { registerPrompts } from './prompts/index.js';
import pkg from '../package.json' with { type: 'json' };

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
  const server = createServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);
  console.log('SSV-FE-MCP-SERVERS started');
  process.on('SIGINT', async () => {
    await transport.close();
    await server.close();
    process.exit(0);
  });
}

main();