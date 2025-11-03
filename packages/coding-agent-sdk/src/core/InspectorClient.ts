import { InspectorEvent, InspectorEventType } from './types.js';
import { Logger } from './Logger.js';

/**
 * Inspector Client - 负责向 Inspector Server 发送事件数据
 * 
 * 功能：
 * - 检查环境变量 CODING_AGENT_INSPECTOR
 * - 使用 WebSocket 双向通信，向 ws://localhost:9977 发送数据
 * - 静默失败，不阻塞业务执行
 * - 自动重连，保证可靠性
 */
export class InspectorClient {
    private readonly inspectorUrl: string = 'ws://localhost:9977';
    private readonly enabled: boolean;
    private readonly toolName: string;
    private logger?: Logger;
    private ws?: WebSocket;
    private isConnecting: boolean = false;
    private reconnectAttempts: number = 0;
    private maxReconnectAttempts: number = 5;
    private reconnectDelay: number = 1000; // 初始 1 秒
    private maxReconnectDelay: number = 30000; // 最大 30 秒
    private reconnectTimer?: NodeJS.Timeout;
    private eventQueue: Array<{ eventType: InspectorEventType; processId: string; data: any }> = [];

    constructor(toolName: string, logger?: Logger) {
        this.toolName = toolName;
        this.logger = logger;
        
        // 检查环境变量
        const envValue = process.env.CODING_AGENT_INSPECTOR;
        this.enabled = envValue === 'true';
        
        // 如果启用，建立 WebSocket 连接
        if (this.enabled) {
            this.connect();
        }
        
        // 记录环境变量状态
        if (this.logger) {
            this.logger.sdkLog(
                `InspectorClient initialized: enabled=${this.enabled}, ` +
                `CODING_AGENT_INSPECTOR="${envValue || 'not set'}", ` +
                `inspectorUrl=${this.inspectorUrl}, ` +
                `protocol=WebSocket`
            ).catch(() => {
                // 静默失败
            });
        }
    }

    /**
     * 检查是否启用 Inspector
     */
    isEnabled(): boolean {
        return this.enabled;
    }

    /**
     * 发送 SDK 初始化事件
     * 应该在 processId 生成后立即调用
     */
    async sendInitEvent(processId: string): Promise<void> {
        if (!this.enabled) {
            return;
        }

        await this.sendEvent(
            InspectorEventType.SDK_INIT,
            processId,
            {
                toolName: this.toolName,
                timestamp: Date.now(),
            }
        );

        if (this.logger) {
            this.logger.sdkLog(
                `InspectorClient: ✓ Sent SDK_INIT event (processId=${processId})`
            ).catch(() => {});
        }
    }

    /**
     * 建立 WebSocket 连接
     */
    private connect(): void {
        if (this.isConnecting || (this.ws && this.ws.readyState === WebSocket.OPEN)) {
            return;
        }

        this.isConnecting = true;

        try {
            const ws = new WebSocket(this.inspectorUrl);
            
            ws.onopen = () => {
                this.isConnecting = false;
                this.reconnectAttempts = 0;
                this.reconnectDelay = 1000;
                
                if (this.logger) {
                    this.logger.sdkLog(`InspectorClient: ✓ WebSocket connected to ${this.inspectorUrl}`).catch(() => {});
                }

                // 发送队列中的事件
                this.flushEventQueue();
            };

            ws.onclose = () => {
                this.isConnecting = false;
                this.ws = undefined;

                if (this.logger) {
                    this.logger.sdkLog(`InspectorClient: WebSocket closed`).catch(() => {});
                }

                // 尝试重连
                if (this.enabled && this.reconnectAttempts < this.maxReconnectAttempts) {
                    this.scheduleReconnect();
                } else if (this.reconnectAttempts >= this.maxReconnectAttempts) {
                    if (this.logger) {
                        this.logger.sdkLog(`InspectorClient: Max reconnect attempts reached, giving up`).catch(() => {});
                    }
                }
            };

            ws.onerror = (error) => {
                this.isConnecting = false;
                if (this.logger) {
                    this.logger.sdkLog(`InspectorClient: WebSocket error: ${error}`).catch(() => {});
                }
            };

            ws.onmessage = (event) => {
                // 可以在这里处理服务器发送的消息（如果有需要）
                if (this.logger) {
                    this.logger.sdkLog(`InspectorClient: Received message: ${event.data}`).catch(() => {});
                }
            };

            this.ws = ws;
        } catch (error) {
            this.isConnecting = false;
            if (this.logger) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                this.logger.sdkLog(`InspectorClient: Failed to create WebSocket: ${errorMessage}`).catch(() => {});
            }
            this.scheduleReconnect();
        }
    }

    /**
     * 安排重连
     */
    private scheduleReconnect(): void {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
        }

        this.reconnectTimer = setTimeout(() => {
            this.reconnectAttempts++;
            if (this.logger) {
                this.logger.sdkLog(`InspectorClient: Reconnecting (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`).catch(() => {});
            }
            this.connect();
            // 指数退避
            this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
        }, this.reconnectDelay);
    }

    /**
     * 发送队列中的事件
     */
    private flushEventQueue(): void {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            return;
        }

        while (this.eventQueue.length > 0) {
            const event = this.eventQueue.shift();
            if (event) {
                this.sendEventSync(event.eventType, event.processId, event.data);
            }
        }
    }

    /**
     * 发送事件到 Inspector Server
     * 
     * @param eventType 事件类型
     * @param processId 进程 ID
     * @param data 事件数据
     */
    async sendEvent(
        eventType: InspectorEventType,
        processId: string,
        data: any
    ): Promise<void> {
        // 如果未启用，直接返回
        if (!this.enabled) {
            return;
        }

        // 如果 WebSocket 未连接，将事件加入队列
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            if (this.reconnectAttempts >= this.maxReconnectAttempts) {
                // 超过最大重连次数，丢弃事件
                if (this.logger) {
                    this.logger.sdkLog(
                        `InspectorClient: Dropping event ${eventType} - max reconnect attempts reached`
                    ).catch(() => {});
                }
                return;
            }
            
            // 加入队列等待连接
            this.eventQueue.push({ eventType, processId, data });
            
            // 如果未连接，尝试连接
            if (!this.isConnecting && (!this.ws || this.ws.readyState === WebSocket.CLOSED)) {
                this.connect();
            }
            return;
        }

        // 直接发送
        this.sendEventSync(eventType, processId, data);
    }

    /**
     * 同步发送事件（内部方法）
     */
    private sendEventSync(
        eventType: InspectorEventType,
        processId: string,
        data: any
    ): void {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            return;
        }

        try {
            const event: InspectorEvent = {
                type: eventType,
                toolName: this.toolName,
                processId,
                timestamp: Date.now(),
                data,
            };

            this.ws.send(JSON.stringify(event));

            if (this.logger) {
                this.logger.sdkLog(
                    `InspectorClient: ✓ Successfully sent event ${eventType} via WebSocket (processId=${processId})`
                ).catch(() => {});
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (this.logger) {
                this.logger.sdkLog(
                    `InspectorClient: ✗ Failed to send event ${eventType}: ${errorMessage}`
                ).catch(() => {});
            }
        }
    }

    /**
     * 健康检查
     */
    async healthCheck(): Promise<boolean> {
        if (!this.enabled) {
            return false;
        }

        // WebSocket 模式下，检查连接状态即可
        return this.ws !== undefined && this.ws.readyState === WebSocket.OPEN;
    }

    /**
     * 关闭连接
     */
    close(): void {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
        }
        
        if (this.ws) {
            this.ws.close();
            this.ws = undefined;
        }
    }
}

