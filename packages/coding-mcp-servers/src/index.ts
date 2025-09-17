import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { registerTools } from './tools/index.js';
import { registerPrompts } from './prompts/index.js';
import pkg from '../package.json' with { type: 'json' };
import { SetLevelRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import express from 'express';
import cors from 'cors';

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

// Streamable HTTP 模式启动函数（无状态）
async function startHttpMode() {
  const app = express();
  const port = process.env.PORT || 3000;
  
  // 启用 CORS
  app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));
  
  app.use(express.json());
  
  // 健康检查端点
  app.get('/health', (req, res) => {
    res.json({ 
      status: 'healthy', 
      name: 'SSV-FE-MCP-SERVERS',
      version: pkg.version,
      mode: 'http',
      timestamp: new Date().toISOString()
    });
  });
  
  // MCP Streamable HTTP 端点（无状态模式）
  app.post('/mcp', async (req, res) => {
    // 无状态模式：为每个请求创建新的传输和服务器实例
    // 确保完全隔离，避免多客户端并发连接时的请求 ID 冲突
    try {
      const mcpServer = createServer();
      
      // 设置日志级别处理器
      mcpServer.server.setRequestHandler(SetLevelRequestSchema, request => {
        console.log(`--- Logging level: ${request.params.level}`);
        return {};
      });
      
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      
      res.on('close', () => {
        console.log('Request closed');
        transport.close();
        mcpServer.close();
      });
      
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error('Error handling MCP request:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
          },
          id: null,
        });
      }
    }
  });

  // SSE 通知在无状态模式下不支持
  app.get('/mcp', async (req, res) => {
    console.log('Received GET MCP request');
    res.writeHead(405).end(JSON.stringify({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed."
      },
      id: null
    }));
  });

  // 无状态模式下不需要会话终止
  app.delete('/mcp', async (req, res) => {
    console.log('Received DELETE MCP request');
    res.writeHead(405).end(JSON.stringify({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed."
      },
      id: null
    }));
  });
  
  // 启动服务器
  app.listen(port, () => {
    console.log(`SSV-FE-MCP-SERVERS started in HTTP mode (stateless) on port ${port}`);
    console.log(`Health check: http://localhost:${port}/health`);
    console.log(`MCP endpoint: http://localhost:${port}/mcp`);
  });
  
  // 优雅关闭
  process.on('SIGINT', () => {
    console.log('\nShutting down gracefully...');
    process.exit(0);
  });
}

async function main() {
  const mode = process.env.MCP_MODE || 'stdio';
  
  switch (mode.toLowerCase()) {
    case 'http':
    case 'streamable':
      await startHttpMode();
      break;
    case 'stdio':
    default:
      await startStdioMode();
      break;
  }
}

main().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});