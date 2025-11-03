import { promises as fs } from 'fs';
import { join } from 'path';
import dayjs from 'dayjs';
import { getSafeWorkingDir } from './utils.js';
import { FileLifecycleManager } from './FileLifecycleManager.js';
import { InspectorClient } from './InspectorClient.js';
import { InspectorEventType } from './types.js';

/**
 * 文件日志器 - 用于调试 MCP 工具
 * 
 * 日志会自动管理生命周期（保留3天，最少3个）
 */
export class Logger {
    private logFile: string = '';
    private logDir: string = '';
    private toolName?: string;
    private processId?: string;
    private inspectorClient?: InspectorClient;

    constructor(toolName?: string, logDir: string = '.coding-agent/logs') {
        this.toolName = toolName;
        this.logDir = getSafeWorkingDir(logDir);
        this.updateLogFile();
    }

    /**
     * 设置 InspectorClient
     */
    setInspectorClient(inspectorClient: InspectorClient): void {
        this.inspectorClient = inspectorClient;
    }

    /**
     * 设置 processId（运行时调用）
     */
    setProcessId(processId: string): void {
        this.processId = processId;
        this.updateLogFile();
    }

    /**
     * SDK 内部使用的日志方法，自动添加 [SDK] 标签
     * @param message 日志消息
     */
    async sdkLog(message: string): Promise<void> {
        await this.logWithTag('SDK', message);
    }

    /**
     * 提供给 MCP 开发者使用的日志方法，自动添加 [TOOL] 标签
     * @param message 日志消息
     */
    async log(message: string): Promise<void> {
        await this.logWithTag('TOOL', message);
    }

    /**
     * 更新日志文件路径
     */
    private updateLogFile(): void {
        if (this.toolName && this.processId) {
            this.logFile = join(this.logDir, `${this.toolName}_${this.processId}.log`);
        } else {
            this.logFile = join(this.logDir, 'debug.log');
        }
    }

    /**
     * 获取中国时区时间戳
     */
    private getChineseTimestamp(): string {
        return dayjs().tz('Asia/Shanghai').format('YYYY-MM-DD HH:mm:ss.SSS');
    }

    /**
     * 关键信息日志 - 总是输出到 stderr 和文件
     * 用于启动、初始化等关键操作
     * @param message 日志消息
     */
    info(message: string): void {
        const timestamp = this.getChineseTimestamp();
        const logLine = `[${timestamp}] [INFO] ${message}`;
        
        // 总是输出到 stderr（不影响 MCP stdio 协议）
        console.error(logLine);
        
        // 总是写入文件
        this.logWithTag('INFO', message).catch(() => {
            // 忽略文件写入错误
        });
    }

    /**
     * 错误日志 - 总是输出到 stderr 和文件
     * @param message 错误消息
     */
    error(message: string): void {
        const timestamp = this.getChineseTimestamp();
        const logLine = `[${timestamp}] [ERROR] ${message}`;
        
        // 总是输出到 stderr
        console.error(logLine);
        
        // 总是写入文件
        this.logWithTag('ERROR', message).catch(() => {
            // 忽略文件写入错误
        });
    }

    /**
     * 内部日志写入方法
     * @param tag 日志标签
     * @param message 日志消息
     */
    private async logWithTag(tag: string, message: string): Promise<void> {
        try {
            const timestamp = this.getChineseTimestamp();
            const logLine = `[${timestamp}] [${tag}] ${message}\n`;
            
            // 确保目录存在
            await this.ensureDirectoryExists();
            
            // 追加日志
            await fs.appendFile(this.logFile, logLine, 'utf-8');
            
            // 发送日志事件到 Inspector
            // 仅转发 TOOL 日志；SDK/INFO/ERROR 一律不转发，防止形成回路并降低噪音
            const shouldForwardToInspector = tag === 'TOOL';
            if (this.inspectorClient && this.inspectorClient.isEnabled() && this.processId && shouldForwardToInspector) {
                this.inspectorClient.sendEvent(
                    InspectorEventType.LOG,
                    this.processId,
                    {
                        tag,
                        message,
                        timestamp: dayjs().tz('Asia/Shanghai').toISOString(),
                    }
                ).catch(() => {
                    // 静默失败，不影响业务
                });
            }
            
            // 自动清理过期日志
            await this.cleanupExpiredLogs();
        } catch (error) {
            // 日志失败不影响主流程
        }
    }

    /**
     * 清理过期的日志文件
     */
    private async cleanupExpiredLogs(): Promise<void> {
        if (!this.toolName) {
            return;
        }

        // 不传入 logger，FileLifecycleManager 内部的日志会被静默处理
        const lifecycleManager = new FileLifecycleManager();
        
        // 清理配置: 3天过期，最少保留3个
        await lifecycleManager.cleanup(this.logDir, `${this.toolName}_`, {
            retentionDays: 3,
            minKeepCount: 3
        });
    }

    private async ensureDirectoryExists(): Promise<void> {
        try {
            await fs.access(this.logDir);
        } catch {
            await fs.mkdir(this.logDir, { recursive: true });
        }
    }

    async clear(): Promise<void> {
        try {
            await fs.unlink(this.logFile);
        } catch {
            // 文件不存在，忽略
        }
    }

    /**
     * 获取当前日志文件的绝对路径
     */
    getLogFilePath(): string {
        return this.logFile;
    }
}

