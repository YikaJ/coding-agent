import { promises as fs } from 'fs';
import { join } from 'path';
import { Logger } from './Logger.js';

/**
 * 文件清理配置
 */
export interface CleanupConfig {
    /** 保留天数 */
    retentionDays: number;
    /** 最少保留文件数（兜底） */
    minKeepCount: number;
    /** 是否排除包含特定标记的文件（如 _inprogress） */
    excludePattern?: string;
}

/**
 * 统一的文件生命周期管理器
 * 负责清理过期文件，支持可配置的保留策略
 */
export class FileLifecycleManager {
    private logger: Logger;

    constructor(logger?: Logger) {
        this.logger = logger || new Logger();
    }

    /**
     * 清理过期文件
     * 
     * @param directory 目录路径
     * @param filePattern 文件匹配模式（用于过滤文件）
     * @param config 清理配置
     */
    async cleanup(directory: string, filePattern: string, config: CleanupConfig): Promise<void> {
        try {
            const files = await fs.readdir(directory);
            
            // 过滤文件并获取创建时间
            const matchedFiles = [];
            for (const file of files) {
                const includesPattern = file.includes(filePattern);
                const shouldExclude = config.excludePattern && file.includes(config.excludePattern);
                
                if (includesPattern && !shouldExclude) {
                    try {
                        const path = join(directory, file);
                        const stats = await fs.stat(path);
                        matchedFiles.push({
                            filename: file,
                            path,
                            birthtimeMs: stats.birthtimeMs
                        });
                    } catch (error) {
                        // 文件可能已被删除，忽略
                    }
                }
            }

            if (matchedFiles.length === 0) {
                return;
            }

            // 按创建时间排序（最新的在前）
            matchedFiles.sort((a, b) => b.birthtimeMs - a.birthtimeMs);

            // 保留最新的 N 个文件
            const filesToCheck = matchedFiles.slice(config.minKeepCount);

            if (filesToCheck.length === 0) {
                return;
            }

            // 计算过期时间点
            const now = new Date();
            const expiryTime = now.getTime() - config.retentionDays * 24 * 60 * 60 * 1000;

            let deletedCount = 0;

            // 检查过期并删除
            for (const file of filesToCheck) {
                try {
                    if (file.birthtimeMs < expiryTime) {
                        await fs.unlink(file.path);
                        deletedCount++;
                        
                        if (this.logger.isVerbose()) {
                            await this.logger.sdkLog(`Cleaned up expired file: ${file.filename}`);
                        }
                    }
                } catch (error) {
                    await this.logger.sdkLog(`Failed to process file ${file.filename}: ${error}`);
                }
            }

            if (this.logger.isVerbose() && deletedCount > 0) {
                await this.logger.sdkLog(`Cleanup completed: deleted ${deletedCount} expired file(s)`);
            }
        } catch (error) {
            // 清理失败不影响主流程
            await this.logger.sdkLog(`Failed to cleanup directory ${directory}: ${error}`);
        }
    }

    /**
     * 清理目录中的文件（简化版，只保留最新的 N 个文件）
     * 
     * @param directory 目录路径
     * @param filePattern 文件匹配模式
     * @param keepCount 保留的文件数量
     */
    async cleanupExcessFiles(directory: string, filePattern: string, keepCount: number): Promise<void> {
        try {
            const files = await fs.readdir(directory);
            
            // 过滤出匹配的文件并获取创建时间
            const matchedFiles = [];
            for (const file of files) {
                if (file.includes(filePattern)) {
                    try {
                        const path = join(directory, file);
                        const stats = await fs.stat(path);
                        matchedFiles.push({
                            filename: file,
                            path,
                            birthtimeMs: stats.birthtimeMs
                        });
                    } catch (error) {
                        // 忽略错误
                    }
                }
            }

            // 按创建时间排序（最新的在前）
            matchedFiles.sort((a, b) => b.birthtimeMs - a.birthtimeMs);

            // 删除超出保留数量的文件
            if (matchedFiles.length > keepCount) {
                const filesToDelete = matchedFiles.slice(keepCount);
                
                for (const file of filesToDelete) {
                    try {
                        await fs.unlink(file.path);
                        
                        if (this.logger.isVerbose()) {
                            await this.logger.sdkLog(`Deleted excess file: ${file.filename}`);
                        }
                    } catch (error) {
                        await this.logger.sdkLog(`Failed to delete file ${file.filename}: ${error}`);
                    }
                }
            }
        } catch (error) {
            await this.logger.sdkLog(`Failed to cleanup excess files in ${directory}: ${error}`);
        }
    }
}
