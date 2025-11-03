import { InspectorEvent, InspectorEventType } from './types.js';
import { Logger } from './Logger.js';

/**
 * Inspector Client - 负责向 Inspector Server 发送事件数据
 * 
 * 功能：
 * - 检查环境变量 CODING_AGENT_INSPECTOR
 * - 异步 HTTP 客户端，向 http://localhost:9977 发送数据
 * - 静默失败，不阻塞业务执行
 */
export class InspectorClient {
    private readonly inspectorUrl: string = 'http://localhost:9977';
    private readonly enabled: boolean;
    private readonly toolName: string;
    private logger?: Logger;
    private healthCheckPerformed: boolean = false;
    private lastHealthCheckResult: boolean | null = null;

    constructor(toolName: string, logger?: Logger) {
        this.toolName = toolName;
        this.logger = logger;
        
        // 检查环境变量
        const envValue = process.env.CODING_AGENT_INSPECTOR;
        this.enabled = envValue === 'true';
        
        // 记录环境变量状态
        if (this.logger) {
            this.logger.sdkLog(
                `InspectorClient initialized: enabled=${this.enabled}, ` +
                `CODING_AGENT_INSPECTOR="${envValue || 'not set'}", ` +
                `inspectorUrl=${this.inspectorUrl}`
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

        // 首次发送事件时执行健康检查
        if (!this.healthCheckPerformed) {
            await this.performInitialHealthCheck();
        }

        // 记录开始发送事件
        if (this.logger) {
            this.logger.sdkLog(
                `InspectorClient: Attempting to send event ${eventType} to ${this.inspectorUrl}/events (processId=${processId})`
            ).catch(() => {
                // 静默失败
            });
        }

        // 异步发送，不阻塞业务
        this.sendEventAsync(eventType, processId, data).catch((error) => {
            // 记录错误但不抛出
            if (this.logger) {
                this.logger.sdkLog(
                    `InspectorClient: Failed to send event ${eventType}: ${error instanceof Error ? error.message : String(error)}`
                ).catch(() => {
                    // 静默失败
                });
            }
        });
    }

    /**
     * 执行初始健康检查
     */
    private async performInitialHealthCheck(): Promise<void> {
        this.healthCheckPerformed = true;
        
        if (this.logger) {
            this.logger.sdkLog(`InspectorClient: Performing initial health check on ${this.inspectorUrl}/health`).catch(() => {});
        }

        const result = await this.healthCheck();
        this.lastHealthCheckResult = result;

        if (this.logger) {
            if (result) {
                this.logger.sdkLog(`InspectorClient: ✓ Health check passed - Inspector Server is available`).catch(() => {});
            } else {
                this.logger.sdkLog(
                    `InspectorClient: ✗ Health check failed - Inspector Server may not be running. ` +
                    `Events will be sent but may fail silently.`
                ).catch(() => {});
            }
        }
    }

    /**
     * 异步发送事件（内部方法）
     */
    private async sendEventAsync(
        eventType: InspectorEventType,
        processId: string,
        data: any
    ): Promise<void> {
        try {
            const event: InspectorEvent = {
                type: eventType,
                toolName: this.toolName,
                processId,
                timestamp: Date.now(),
                data,
            };

            // 使用 fetch API 发送 POST 请求
            const response = await fetch(`${this.inspectorUrl}/events`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(event),
            });

            // 检查响应状态
            if (response.ok) {
                if (this.logger) {
                    this.logger.sdkLog(
                        `InspectorClient: ✓ Successfully sent event ${eventType} (status=${response.status})`
                    ).catch(() => {});
                }
            } else {
                // 记录错误但继续执行
                const errorText = await response.text().catch(() => response.statusText);
                if (this.logger) {
                    this.logger.sdkLog(
                        `InspectorClient: ✗ Failed to send event ${eventType}: HTTP ${response.status} ${errorText}`
                    ).catch(() => {});
                }
            }
        } catch (error) {
            // 网络错误等异常
            const errorMessage = error instanceof Error ? error.message : String(error);
            if (this.logger) {
                this.logger.sdkLog(
                    `InspectorClient: ✗ Network error sending event ${eventType}: ${errorMessage}`
                ).catch(() => {});
            }
        }
    }

    /**
     * 健康检查（可选，用于启动时检查 Inspector 是否可用）
     */
    async healthCheck(): Promise<boolean> {
        if (!this.enabled) {
            return false;
        }

        try {
            const response = await fetch(`${this.inspectorUrl}/health`, {
                method: 'GET',
                signal: AbortSignal.timeout(1000), // 1秒超时
            });
            const result = response.ok;
            return result;
        } catch (error) {
            if (this.logger) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                this.logger.sdkLog(`InspectorClient: Health check error: ${errorMessage}`).catch(() => {});
            }
            return false;
        }
    }
}

