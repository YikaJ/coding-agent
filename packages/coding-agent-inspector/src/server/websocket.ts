import { WebSocketServer, WebSocket } from 'ws';
import { StoredTaskInfo, InspectorEvent } from '../types/index.js';

/**
 * WebSocket 服务器 - 管理 WebSocket 连接并广播更新
 */
export class WebSocketManager {
  private wss: WebSocketServer;
  private clients: Set<WebSocket> = new Set(); // UI 客户端
  private sdkClients: Map<string, WebSocket> = new Map(); // SDK 客户端（key: toolName_processId）
  private storage?: any;

  constructor(server: any) {
    this.wss = new WebSocketServer({ server });
    this.setupWebSocketServer();
  }

  /**
   * 设置 Storage（用于处理来自 SDK 的事件）
   */
  setStorage(storage: any): void {
    this.storage = storage;
  }

  /**
   * 设置 WebSocket 服务器
   */
  private setupWebSocketServer(): void {
    this.wss.on('connection', (ws: WebSocket) => {
      console.log('WebSocket client connected');
      // 先作为 UI 客户端加入
      this.clients.add(ws);

      // 发送初始状态（连接建立后立即发送）
      if (this.storage) {
        const initialState = this.serializeTaskInfos(this.storage.getAllTaskInfo());
        ws.send(JSON.stringify({ type: 'state', payload: initialState }));
      }

      // 处理消息
      ws.on('message', (data) => {
        try {
          const event: InspectorEvent = JSON.parse(data.toString());
          
          // 验证事件结构
          if (!event.type || !event.toolName || !event.processId) {
            console.error('Invalid WebSocket message format:', event);
            return;
          }

          // 如果消息包含 InspectorEvent 结构，说明是 SDK 客户端
          // 将其从 UI 客户端列表移除，加入 SDK 客户端列表
          if (this.clients.has(ws)) {
            this.clients.delete(ws);
            const sdkKey = `${event.toolName}_${event.processId}`;
            this.sdkClients.set(sdkKey, ws);
            console.log(`SDK client identified: ${sdkKey}`);
          }

          // 处理事件
          if (this.storage) {
            this.storage.handleEvent(event);

            // 广播更新到所有 UI 客户端
            this.broadcastState(this.storage.getAllTaskInfo());
          }
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      });

      // 处理断开连接
      ws.on('close', () => {
        console.log('WebSocket client disconnected');
        this.clients.delete(ws);
        
        // 同时从 SDK 客户端列表移除
        for (const [key, client] of this.sdkClients.entries()) {
          if (client === ws) {
            this.sdkClients.delete(key);
            console.log(`SDK client disconnected: ${key}`);
            
            // 通知 Storage 更新连接状态
            if (this.storage) {
              const [toolName, processId] = key.split('_');
              this.storage.updateConnectionStatus(toolName, processId, false);
              // 广播更新
              this.broadcastState(this.storage.getAllTaskInfo());
            }
            break;
          }
        }
      });

      // 处理错误
      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        this.clients.delete(ws);
        
        // 从 SDK 客户端列表移除
        for (const [key, client] of this.sdkClients.entries()) {
          if (client === ws) {
            this.sdkClients.delete(key);
            break;
          }
        }
      });

      // 处理 ping/pong 保持连接
      ws.on('pong', () => {
        // 客户端响应了 ping
      });
    });

    // 定期发送 ping 保持连接
    const pingInterval = setInterval(() => {
      // UI 客户端
      this.clients.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      });
      // SDK 客户端
      this.sdkClients.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      });
    }, 30000); // 每 30 秒

    // 清理定时器
    this.wss.on('close', () => {
      clearInterval(pingInterval);
    });
  }

  /**
   * 广播状态更新到所有连接的客户端
   */
  broadcastState(taskInfos: StoredTaskInfo[]): void {
    const serialized = this.serializeTaskInfos(taskInfos);
    const message = JSON.stringify({ type: 'state', payload: serialized });

    this.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }

  /**
   * 广播单个事件到所有连接的客户端
   */
  broadcastEvent(event: any): void {
    const message = JSON.stringify({ type: 'event', payload: event });

    this.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }

  /**
   * 广播单个日志到所有连接的客户端
   */
  broadcastLog(log: any): void {
    const message = JSON.stringify({ type: 'log', payload: log });

    this.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(message);
      }
    });
  }

  /**
   * 关闭 WebSocket 服务器
   */
  close(): Promise<void> {
    return new Promise((resolve) => {
      this.wss.close(() => {
        resolve();
      });
    });
  }

  /**
   * 获取连接数
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * 获取 SDK 连接数
   */
  getSdkClientCount(): number {
    return this.sdkClients.size;
  }

  /**
   * 检查 SDK 是否连接
   */
  hasSdkConnection(toolName: string, processId: string): boolean {
    const key = `${toolName}_${processId}`;
    return this.sdkClients.has(key);
  }

  /**
   * 将内部存储结构序列化为可通过 JSON 直出给前端 UI 的结构
   */
  private serializeTaskInfos(taskInfos: StoredTaskInfo[]) {
    const serialized = taskInfos.map((info) => {
      const tasks = Array.from(info.tasks.values());
      
      // 检查是否有任务包含 ioData
      const tasksWithIO = tasks.filter(t => t.ioData && Object.keys(t.ioData).length > 0);
      if (tasksWithIO.length > 0) {
        console.log(`[WebSocket] 📤 Serializing ${info.toolName}/${info.processId}: ${tasksWithIO.length} tasks have ioData`);
        tasksWithIO.forEach(t => {
          console.log(`[WebSocket]   - ${t.taskKey}: ioData keys = ${Object.keys(t.ioData!).join(', ')}`);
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
}

