import { createServer, IncomingMessage, ServerResponse } from 'http';
import { InspectorEvent } from './types.js';
import { Storage } from './storage.js';
import { Display } from './display.js';

const INSPECTOR_PORT = 9977;

/**
 * HTTP Server - 接收来自 MCP Server 的事件
 */
export class InspectorServer {
  private server: ReturnType<typeof createServer>;
  private storage: Storage;
  private display: Display;
  private isRunning: boolean = false;

  constructor(storage: Storage, display: Display) {
    this.storage = storage;
    this.display = display;
    this.server = createServer(this.handleRequest.bind(this));
  }

  /**
   * 处理 HTTP 请求
   */
  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // 设置 CORS 头
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    // 健康检查端点
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', timestamp: Date.now() }));
      return;
    }

    // 接收事件端点
    if (req.method === 'POST' && req.url === '/events') {
      try {
        const body = await this.readBody(req);
        const event: InspectorEvent = JSON.parse(body);

        // 验证事件结构
        if (!event.type || !event.toolName || !event.processId) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid event format' }));
          return;
        }

        // 处理事件
        this.storage.handleEvent(event);
        
        // 触发展示更新
        this.display.update(this.storage.getAllTaskInfo());

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok' }));
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 
          error: error instanceof Error ? error.message : 'Internal server error' 
        }));
      }
      return;
    }

    // 404
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  }

  /**
   * 读取请求体
   */
  private readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk.toString();
      });
      req.on('end', () => {
        resolve(body);
      });
      req.on('error', reject);
    });
  }

  /**
   * 启动服务器
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    return new Promise((resolve, reject) => {
      this.server.listen(INSPECTOR_PORT, '127.0.0.1', () => {
        this.isRunning = true;
        resolve();
      });

      this.server.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE') {
          reject(new Error(`Port ${INSPECTOR_PORT} is already in use. Please close the existing Inspector instance.`));
        } else {
          reject(error);
        }
      });
    });
  }

  /**
   * 停止服务器
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    return new Promise((resolve) => {
      this.server.close(() => {
        this.isRunning = false;
        resolve();
      });
    });
  }

  /**
   * 获取端口号
   */
  getPort(): number {
    return INSPECTOR_PORT;
  }
}

