import { IncomingMessage, ServerResponse } from 'http';
import { InspectorEvent, StoredTaskInfo } from '../types/index.js';

/**
 * 路由处理 - 处理各种 HTTP 请求和访问日志
 */
export class Routes {
  private storage: any;
  private wsManager?: any;

  constructor(storage: any) {
    this.storage = storage;
  }

  /**
   * 设置 WebSocket 管理器
   */
  setWebSocketManager(wsManager: any): void {
    this.wsManager = wsManager;
  }

  /**
   * 记录访问日志
   */
  private logAccess(req: IncomingMessage, statusCode: number): void {
    const timestamp = new Date().toISOString();
    const method = req.method || 'UNKNOWN';
    const url = req.url || '/';
    const ip = req.socket.remoteAddress || 'unknown';
    console.log(`[${timestamp}] ${ip} ${method} ${url} - ${statusCode}`);
  }

  /**
   * 处理所有请求
   */
  async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // 设置 CORS 头
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      this.logAccess(req, 200);
      return;
    }

    // 健康检查端点
    if (req.method === 'GET' && req.url === '/health') {
      this.handleHealthCheck(req, res);
      return;
    }

    // 状态快照端点（Web UI）
    if (req.method === 'GET' && req.url?.startsWith('/api/state')) {
      this.handleGetState(req, res);
      return;
    }

    // SSE 实时端点（Web UI）
    if (req.method === 'GET' && req.url?.startsWith('/api/stream')) {
      await this.handleSSE(req, res);
      return;
    }

    // 接收事件端点
    if (req.method === 'POST' && req.url === '/events') {
      await this.handlePostEvent(req, res);
      return;
    }

    // 静态资源处理
    await this.handleStaticFiles(req, res);
  }

  /**
   * 健康检查
   */
  private handleHealthCheck(req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', timestamp: Date.now() }));
    this.logAccess(req, 200);
  }

  /**
   * 获取状态快照
   */
  private handleGetState(req: IncomingMessage, res: ServerResponse): void {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(this.serializeTaskInfos(this.storage.getAllTaskInfo())));
    this.logAccess(req, 200);
  }

  /**
   * 处理 SSE 连接
   */
  private async handleSSE(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    // 初始发送一次完整状态
    const boot = JSON.stringify({ 
      type: 'state', 
      payload: this.serializeTaskInfos(this.storage.getAllTaskInfo()) 
    });
    res.write(`data: ${boot}\n\n`);

    // 简单轮询推送（后续可事件化）
    const interval = setInterval(() => {
      const payload = JSON.stringify({ 
        type: 'state', 
        payload: this.serializeTaskInfos(this.storage.getAllTaskInfo()) 
      });
      res.write(`data: ${payload}\n\n`);
    }, 1000);

    req.on('close', () => clearInterval(interval));
  }

  /**
   * 处理事件提交
   */
  private async handlePostEvent(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      const body = await this.readBody(req);
      const event: InspectorEvent = JSON.parse(body);

      // 验证事件结构
      if (!event.type || !event.toolName || !event.processId) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid event format' }));
        this.logAccess(req, 400);
        return;
      }

      // 处理事件
      this.storage.handleEvent(event);

      // 通过 WebSocket 广播更新到 UI
      if (this.wsManager) {
        this.wsManager.broadcastState(this.storage.getAllTaskInfo());
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      this.logAccess(req, 200);
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Internal server error' 
      }));
      this.logAccess(req, 500);
    }
  }

  /**
   * 处理静态文件
   */
  private async handleStaticFiles(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // 静态资源（生产模式）：尝试从 UI 构建目录提供
    // 优先使用环境变量 INSPECTOR_UI_DIR，否则使用当前包内的 ui/dist 目录
    const uiDir = process.env.INSPECTOR_UI_DIR || `${process.cwd()}/ui/dist`;
    try {
      const { createReadStream, promises: fsp } = await import('fs');
      const { join } = await import('path');
      const url = (req.url || '/').split('?')[0];
      const filePath = url === '/' ? join(uiDir, 'index.html') : join(uiDir, url);
      // 简单存在性检查
      await fsp.access(filePath);
      // 读文件流式返回
      const stream = createReadStream(filePath);
      stream.on('error', () => {
        res.writeHead(500);
        res.end();
        this.logAccess(req, 500);
      });
      stream.on('open', () => {
        this.logAccess(req, 200);
      });
      stream.pipe(res);
      return;
    } catch {
      // 静态资源不可用则返回 404 JSON
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
      this.logAccess(req, 404);
    }
  }

  /**
   * 将内部存储结构序列化为可通过 JSON 直出给前端 UI 的结构
   * 注意：将 tasks 从 Map 序列化为数组，避免前端出现 .map 不是函数的问题
   */
  private serializeTaskInfos(taskInfos: StoredTaskInfo[]) {
    const serialized = taskInfos.map((info) => {
      const tasks = Array.from(info.tasks.values());
      
      // 检查是否有任务包含 ioData
      const tasksWithIO = tasks.filter(t => t.ioData && Object.keys(t.ioData).length > 0);
      if (tasksWithIO.length > 0) {
        console.log(`[Routes] 📤 Serializing ${info.toolName}/${info.processId}: ${tasksWithIO.length} tasks have ioData`);
        tasksWithIO.forEach(t => {
          console.log(`[Routes]   - ${t.taskKey}: ioData keys = ${Object.keys(t.ioData!).join(', ')}`);
        });
      }
      
      return {
        toolName: info.toolName,
        processId: info.processId,
        tasks,
        logs: info.logs,
        events: info.events,
        connected: info.connected ?? false,
        connectedAt: info.connectedAt,
      };
    });
    
    return serialized;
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
}

