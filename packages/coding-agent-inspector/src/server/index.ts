import { createServer } from 'http';
import { Storage } from '../storage/index.js';
import { Routes } from './routes.js';
import { WebSocketManager } from './websocket.js';

const INSPECTOR_PORT = 9977;

/**
 * HTTP Server - 后台服务
 * 负责接收事件、存储数据、WebSocket 通信
 */
export class InspectorServer {
  private server: ReturnType<typeof createServer>;
  private storage: Storage;
  private routes: Routes;
  private wsManager?: WebSocketManager;
  private isRunning: boolean = false;

  constructor(storage: Storage) {
    this.storage = storage;
    this.routes = new Routes(storage);
    this.server = createServer(this.routes.handleRequest.bind(this.routes));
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
        // 创建 WebSocket 服务器
        this.wsManager = new WebSocketManager(this.server);
        // 设置 Storage 到 WebSocketManager
        this.wsManager.setStorage(this.storage);
        // 将 WebSocket 管理器连接到 routes
        this.routes.setWebSocketManager(this.wsManager);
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

    // 先关闭 WebSocket 服务器
    if (this.wsManager) {
      await this.wsManager.close();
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

  /**
   * 获取 WebSocket 管理器（用于广播消息）
   */
  getWebSocketManager(): WebSocketManager | undefined {
    return this.wsManager;
  }
}

