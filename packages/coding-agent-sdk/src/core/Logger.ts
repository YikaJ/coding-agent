import { promises as fs } from 'fs';
import { join } from 'path';
import { getSafeWorkingDir } from './utils.js';

/**
 * 文件日志器 - 用于调试 MCP 工具
 * 
 * 使用方式：
 * 1. 命令行参数：npx your-mcp-server --verbose
 * 2. 环境变量：CODING_AGENT_VERBOSE=true
 * 3. 构造函数：new Logger('.coding-agent/debug.log', true)
 */
export class Logger {
    private logFile: string;
    private verbose: boolean;

    constructor(logFile: string = '.coding-agent/debug.log', verbose?: boolean) {
        // 使用绝对路径
        this.logFile = getSafeWorkingDir(logFile);
        
        // 优先级：构造函数参数 > 命令行参数 > 环境变量
        this.verbose = verbose !== undefined 
            ? verbose 
            : this.detectVerboseMode();
    }

    /**
     * 获取当前是否为 verbose 模式
     */
    isVerbose(): boolean {
        return this.verbose;
    }

    /**
     * 检测是否开启 verbose 模式
     * 优先级：命令行参数 --verbose > 环境变量 CODING_AGENT_VERBOSE
     */
    private detectVerboseMode(): boolean {
        // 检查命令行参数
        if (process.argv.includes('--verbose') || process.argv.includes('-v')) {
            return true;
        }

        // 检查环境变量
        if (process.env.CODING_AGENT_VERBOSE === 'true' || process.env.CODING_AGENT_VERBOSE === '1') {
            return true;
        }

        return false;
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
     * 关键信息日志 - 总是输出到 stderr 和文件（如果 verbose）
     * 用于启动、初始化等关键操作
     * @param message 日志消息
     */
    info(message: string): void {
        const timestamp = new Date().toISOString();
        const logLine = `[${timestamp}] [INFO] ${message}`;
        
        // 总是输出到 stderr（不影响 MCP stdio 协议）
        console.error(logLine);
        
        // 如果是 verbose 模式，也写入文件
        if (this.verbose) {
            this.logWithTag('INFO', message).catch(() => {
                // 忽略文件写入错误
            });
        }
    }

    /**
     * 错误日志 - 总是输出到 stderr 和文件（如果 verbose）
     * @param message 错误消息
     */
    error(message: string): void {
        const timestamp = new Date().toISOString();
        const logLine = `[${timestamp}] [ERROR] ${message}`;
        
        // 总是输出到 stderr
        console.error(logLine);
        
        // 如果是 verbose 模式，也写入文件
        if (this.verbose) {
            this.logWithTag('ERROR', message).catch(() => {
                // 忽略文件写入错误
            });
        }
    }

    /**
     * 内部日志写入方法
     * @param tag 日志标签
     * @param message 日志消息
     */
    private async logWithTag(tag: string, message: string): Promise<void> {
        // 如果未开启 verbose 模式，不写入日志
        if (!this.verbose) {
            return;
        }

        try {
            const timestamp = new Date().toISOString();
            const logLine = `[${timestamp}] [${tag}] ${message}\n`;
            
            // 确保目录存在
            await this.ensureDirectoryExists();
            
            // 追加日志
            await fs.appendFile(this.logFile, logLine, 'utf-8');
        } catch (error) {
            // 日志失败不影响主流程
        }
    }

    private async ensureDirectoryExists(): Promise<void> {
        try {
            const dir = this.logFile.substring(0, this.logFile.lastIndexOf('/'));
            await fs.access(dir);
        } catch {
            const dir = this.logFile.substring(0, this.logFile.lastIndexOf('/'));
            await fs.mkdir(dir, { recursive: true });
        }
    }

    async clear(): Promise<void> {
        try {
            await fs.unlink(this.logFile);
        } catch {
            // 文件不存在，忽略
        }
    }
}

