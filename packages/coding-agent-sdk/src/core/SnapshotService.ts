import { promises as fs } from 'fs';
import { join } from 'path';
import dayjs from 'dayjs';
import { TaskSnapshot } from './types.js';
import { Logger } from './Logger.js';
import { getSafeWorkingDir } from './utils.js';

/**
 * 快照服务 - 负责任务快照的保存和加载
 */
export class SnapshotService {
    private snapshotDir: string;
    private logger: Logger;

    constructor(snapshotDir: string = '.coding-agent/snapshots', logger?: Logger) {
        this.snapshotDir = getSafeWorkingDir(snapshotDir);
        this.logger = logger || new Logger();
    }

    /**
     * 保存快照
     * @param snapshot 快照数据
     * @returns 快照文件路径
     */
    async saveSnapshot(snapshot: TaskSnapshot): Promise<string> {
        try {
            await this.ensureDirectoryExists();
            
            // 使用 {toolName}_{processId}_inprogress.json 命名
            const sanitizedName = this.sanitizeToolName(snapshot.toolName);
            const filename = `${sanitizedName}_${snapshot.processId}_inprogress.json`;
            const snapshotPath = join(this.snapshotDir, filename);
            const snapshotData = JSON.stringify(snapshot, null, 2);
            
            await fs.writeFile(snapshotPath, snapshotData, 'utf-8');
            
            if (this.logger.isVerbose()) {
                await this.logger.sdkLog(`Snapshot saved to: ${snapshotPath}`);
            }
            
            // 自动清理过期快照
            await this.cleanupExpiredSnapshots(snapshot.toolName);
            
            return snapshotPath;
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
            
            // 先查找 _inprogress 文件（进行中的工作流）
            const inprogressPattern = `${sanitizedName}_`;
            const inprogressFiles = files
                .filter(file => file.includes(`${inprogressPattern}`) && file.endsWith('_inprogress.json'))
                .map(file => ({
                    filename: file,
                    path: join(this.snapshotDir, file),
                    processId: file.split('_')[1] // 从 {toolName}_{processId}_inprogress.json 中提取
                }))
                .sort((a, b) => b.processId.localeCompare(a.processId)); // 按 processId 降序
            
            if (inprogressFiles.length > 0) {
                const latestInprogress = inprogressFiles[0];
                const content = await fs.readFile(latestInprogress.path, 'utf-8');
                const snapshot: TaskSnapshot = JSON.parse(content);
                await this.logger.sdkLog(`Loaded inprogress snapshot: ${latestInprogress.filename}`);
                return snapshot;
            }
            
            // 如果没有 _inprogress，查找已完成的快照
            const completedFiles = files
                .filter(file => file.startsWith(`${sanitizedName}_`) && !file.includes('_inprogress'))
                .map(file => ({
                    filename: file,
                    path: join(this.snapshotDir, file),
                    processId: file.replace(`${sanitizedName}_`, '').replace('.json', '')
                }))
                .sort((a, b) => b.processId.localeCompare(a.processId));
            
            if (completedFiles.length === 0) {
                await this.logger.sdkLog(`No snapshot found for tool: ${toolName}`);
                return null;
            }
            
            const latestCompleted = completedFiles[0];
            const content = await fs.readFile(latestCompleted.path, 'utf-8');
            const snapshot: TaskSnapshot = JSON.parse(content);
            await this.logger.sdkLog(`Loaded completed snapshot: ${latestCompleted.filename}`);
            return snapshot;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            await this.logger.sdkLog(`Failed to load snapshot: ${errorMessage}`);
            return null;
        }
    }

    /**
     * 归档快照（工作流完成时调用）
     * @param processId 工作流进程 ID
     * @param toolName 工具名称
     */
    async archiveSnapshot(processId: string, toolName: string): Promise<void> {
        try {
            const sanitizedName = this.sanitizeToolName(toolName);
            const inprogressFile = `${sanitizedName}_${processId}_inprogress.json`;
            const archivedFile = `${sanitizedName}_${processId}.json`;
            
            const inprogressPath = join(this.snapshotDir, inprogressFile);
            const archivedPath = join(this.snapshotDir, archivedFile);
            
            // 检查文件是否存在
            try {
                await fs.access(inprogressPath);
            } catch {
                await this.logger.sdkLog(`Inprogress snapshot not found: ${inprogressPath}`);
                return;
            }
            
            // 重命名文件
            await fs.rename(inprogressPath, archivedPath);
            
            if (this.logger.isVerbose()) {
                await this.logger.sdkLog(`Snapshot archived: ${inprogressFile} → ${archivedFile}`);
            }
            
            // 归档后触发清理
            await this.cleanupExpiredSnapshots(toolName);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            await this.logger.sdkLog(`Failed to archive snapshot: ${errorMessage}`);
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
     * 清理工具名中的特殊字符
     */
    private sanitizeToolName(toolName: string): string {
        return toolName.replace(/[^a-zA-Z0-9_-]/g, '_');
    }

    /**
     * 清理过期的快照文件
     * @param toolName 工具名称（只清理同一工具的快照）
     */
    private async cleanupExpiredSnapshots(toolName: string): Promise<void> {
        try {
            const sanitizedName = this.sanitizeToolName(toolName);
            const files = await fs.readdir(this.snapshotDir);
            
            // 只处理已完成的快照（不含 _inprogress）
            const completedSnapshots = files
                .filter(file => file.startsWith(`${sanitizedName}_`) && !file.includes('_inprogress'))
                .map(file => ({
                    filename: file,
                    path: join(this.snapshotDir, file),
                    processId: file.replace(`${sanitizedName}_`, '').replace('.json', '')
                }))
                .sort((a, b) => b.processId.localeCompare(a.processId)); // 按 processId 降序
            
            const now = Date.now();
            const thirtyMinutesAgo = now - 30 * 60 * 1000;
            
            // 保留最新的 3 个
            const snapshotsToCheck = completedSnapshots.slice(3);
            
            for (const snapshot of snapshotsToCheck) {
                const processIdTimestamp = parseInt(snapshot.processId);
                if (!isNaN(processIdTimestamp) && processIdTimestamp < thirtyMinutesAgo) {
                    try {
                        await fs.unlink(snapshot.path);
                        if (this.logger.isVerbose()) {
                            await this.logger.sdkLog(`Cleaned up expired snapshot: ${snapshot.filename}`);
                        }
                    } catch (error) {
                        await this.logger.sdkLog(`Failed to delete snapshot ${snapshot.filename}: ${error}`);
                    }
                }
            }
        } catch (error) {
            await this.logger.sdkLog(`Failed to cleanup expired snapshots: ${error}`);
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
