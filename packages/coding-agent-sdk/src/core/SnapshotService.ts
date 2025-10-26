import { promises as fs } from 'fs';
import { join, resolve } from 'path';
import dayjs from 'dayjs';
import { TaskSnapshot } from './types.js';
import { Logger } from './Logger.js';

/**
 * 快照服务 - 负责任务快照的保存和加载
 */
export class SnapshotService {
    private snapshotDir: string;
    private logger: Logger;

    constructor(snapshotDir: string = '.coding-agent/snapshots', logger?: Logger) {
        this.snapshotDir = resolve(process.cwd(), snapshotDir);
        this.logger = logger || new Logger();
    }

    /**
     * 保存快照
     * @param snapshot 快照数据
     */
    async saveSnapshot(snapshot: TaskSnapshot): Promise<void> {
        try {
            await this.ensureDirectoryExists();
            
            const filename = this.generateSnapshotFilename(snapshot.timestamp, snapshot.toolName);
            const snapshotPath = join(this.snapshotDir, filename);
            const snapshotData = JSON.stringify(snapshot, null, 2);
            
            await fs.writeFile(snapshotPath, snapshotData, 'utf-8');
            
            if (this.logger.isVerbose()) {
                await this.logger.sdkLog(`Snapshot saved to: ${snapshotPath}`);
            }
            
            // 自动清理过期快照
            await this.cleanupExpiredSnapshots(snapshot.toolName);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            await this.logger.sdkLog(`Failed to save snapshot: ${errorMessage}`);
            throw new Error(`Failed to save snapshot: ${errorMessage}`);
        }
    }

    /**
     * 加载最新快照
     * @param toolName 工具名称
     * @returns 快照数据或 null
     */
    async loadLatestSnapshot(toolName: string): Promise<TaskSnapshot | null> {
        try {
            await this.logger.sdkLog(`Loading latest snapshot for tool: ${toolName}`);
            
            const sanitizedName = this.sanitizeToolName(toolName);
            const files = await fs.readdir(this.snapshotDir);
            
            // 找到该工具的所有快照文件
            const toolSnapshots = files
                .filter(file => file.endsWith(`_${sanitizedName}.json`))
                .map(file => ({
                    filename: file,
                    path: join(this.snapshotDir, file),
                    timestamp: this.extractTimestampFromFilename(file)
                }))
                .filter(item => item.timestamp !== null)
                .sort((a, b) => b.timestamp! - a.timestamp!); // 按时间降序排列
            
            if (toolSnapshots.length === 0) {
                await this.logger.sdkLog(`No snapshot found for tool: ${toolName}`);
                return null;
            }
            
            // 读取最新的快照
            const latestSnapshot = toolSnapshots[0];
            const content = await fs.readFile(latestSnapshot.path, 'utf-8');
            const snapshot: TaskSnapshot = JSON.parse(content);
            
            await this.logger.sdkLog(`Loaded snapshot: ${latestSnapshot.filename}`);
            return snapshot;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            await this.logger.sdkLog(`Failed to load snapshot: ${errorMessage}`);
            return null;
        }
    }

    /**
     * 列出所有快照
     * @param toolName 工具名称
     * @returns 快照列表
     */
    async listSnapshots(toolName: string): Promise<TaskSnapshot[]> {
        try {
            const snapshot = await this.loadLatestSnapshot(toolName);
            return snapshot ? [snapshot] : [];
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            await this.logger.sdkLog(`Failed to list snapshots: ${errorMessage}`);
            return [];
        }
    }

    /**
     * 确保快照目录存在
     */
    private async ensureDirectoryExists(): Promise<void> {
        try {
            await fs.mkdir(this.snapshotDir, { recursive: true });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            throw new Error(`Failed to create snapshot directory: ${errorMessage}`);
        }
    }

    /**
     * 将时间戳转换为可读格式 YYYYMMDDHHmmss
     */
    private formatTimestamp(timestamp: number): string {
        return dayjs(timestamp).format('YYYYMMDDHHmmss');
    }

    /**
     * 清理工具名中的特殊字符
     */
    private sanitizeToolName(toolName: string): string {
        return toolName.replace(/[^a-zA-Z0-9_-]/g, '_');
    }

    /**
     * 生成快照文件名
     */
    private generateSnapshotFilename(timestamp: number, toolName: string): string {
        const formattedTime = this.formatTimestamp(timestamp);
        const sanitizedName = this.sanitizeToolName(toolName);
        return `${formattedTime}_${sanitizedName}.json`;
    }

    /**
     * 清理过期的快照文件
     * @param toolName 工具名称（只清理同一工具的快照）
     */
    private async cleanupExpiredSnapshots(toolName: string): Promise<void> {
        try {
            const sanitizedName = this.sanitizeToolName(toolName);
            const files = await fs.readdir(this.snapshotDir);
            
            // 过滤出当前工具的快照文件
            const toolSnapshots = files
                .filter(file => file.endsWith(`_${sanitizedName}.json`))
                .map(file => ({
                    filename: file,
                    path: join(this.snapshotDir, file),
                    timestamp: this.extractTimestampFromFilename(file)
                }))
                .filter(item => item.timestamp !== null)
                .sort((a, b) => b.timestamp! - a.timestamp!); // 按时间降序排列
            
            const now = Date.now();
            const thirtyMinutesAgo = now - 30 * 60 * 1000; // 30 分钟前
            
            // 保留最近 3 个快照（兜底保护）
            const snapshotsToCheck = toolSnapshots.slice(3);
            
            // 删除超过 30 分钟的快照
            for (const snapshot of snapshotsToCheck) {
                if (snapshot.timestamp! < thirtyMinutesAgo) {
                    try {
                        await fs.unlink(snapshot.path);
                        if (this.logger.isVerbose()) {
                            await this.logger.sdkLog(`Cleaned up expired snapshot: ${snapshot.filename}`);
                        }
                    } catch (error) {
                        // 忽略删除失败的错误
                        await this.logger.sdkLog(`Failed to delete snapshot ${snapshot.filename}: ${error}`);
                    }
                }
            }
        } catch (error) {
            // 清理失败不应影响快照保存
            await this.logger.sdkLog(`Failed to cleanup expired snapshots: ${error}`);
        }
    }

    /**
     * 从文件名提取时间戳
     */
    private extractTimestampFromFilename(filename: string): number | null {
        try {
            // 文件名格式：YYYYMMDDHHmmss_toolName.json
            const match = filename.match(/^(\d{14})_/);
            if (!match) return null;
            
            const timeStr = match[1];
            // 使用 dayjs 解析时间字符串
            const parsed = dayjs(timeStr, 'YYYYMMDDHHmmss');
            
            if (!parsed.isValid()) return null;
            
            return parsed.valueOf();
        } catch (error) {
            return null;
        }
    }

    /**
     * 获取快照目录路径
     * @returns 快照目录路径
     */
    getSnapshotDir(): string {
        return this.snapshotDir;
    }
}
