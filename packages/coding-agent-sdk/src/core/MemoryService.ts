import { promises as fs } from 'fs';
import { join, dirname } from 'path';
import { MemoryContent } from './types.js';
import { Logger } from './Logger.js';
import { getSafeWorkingDir } from './utils.js';
import { FileLifecycleManager } from './FileLifecycleManager.js';

/**
 * Memory 服务 - 负责任务记忆的文件读写
 */
export class MemoryService {
    private memoryDir: string;
    private logger: Logger;

    constructor(memoryDir: string = '.coding-agent/memories', logger?: Logger) {
        // 使用绝对路径
        this.memoryDir = getSafeWorkingDir(memoryDir);
        this.logger = logger || new Logger();
    }

    /**
     * 写入 memory 文件
     * @param content Memory 内容
     * @param processId 工作流进程 ID
     */
    async writeMemory(content: MemoryContent, processId: string): Promise<void> {
        try {
            await this.logger.sdkLog(`MemoryService.writeMemory called: taskKey=${content.taskKey}, processId=${processId}`);
            await this.logger.sdkLog(`Current working directory: ${process.cwd()}`);
            
            // 确保目录存在
            await this.ensureDirectoryExists();
            await this.logger.sdkLog(`Directory ensured: ${this.memoryDir}`);

            // 生成文件名
            const filename = `${content.taskKey}_${processId}.md`;
            const filepath = join(this.memoryDir, filename);
            await this.logger.sdkLog(`Target filepath: ${filepath}`);

            // 生成 Markdown 内容
            const markdown = this.generateMemoryMarkdown(content);
            await this.logger.sdkLog(`Markdown generated, ${markdown.length} bytes`);

            // 写入文件
            await fs.writeFile(filepath, markdown, 'utf-8');
            await this.logger.sdkLog(`Memory file written: ${filepath}`);
            
            // 自动清理过期的 memory 文件
            await this.cleanupExpiredMemories();
        } catch (error) {
            await this.logger.sdkLog(`ERROR writing memory for task ${content.taskKey}: ${error instanceof Error ? error.message : String(error)}`);
            // 不抛出错误，避免阻塞任务执行
        }
    }

    /**
     * 加载指定任务的 memory 文件
     * @param taskKeys 任务 key 列表
     * @param processId 工作流进程 ID
     * @returns Memory 内容的映射
     */
    async loadMemories(taskKeys: string[], processId: string): Promise<Record<string, MemoryContent>> {
        const memories: Record<string, MemoryContent> = {};

        for (const taskKey of taskKeys) {
            try {
                const filename = `${taskKey}_${processId}.md`;
                const filepath = join(this.memoryDir, filename);

                // 读取文件
                const markdown = await fs.readFile(filepath, 'utf-8');

                // 解析 Markdown
                const content = this.parseMemoryMarkdown(markdown, taskKey);
                memories[taskKey] = content;
            } catch (error) {
                // 文件不存在或解析失败，跳过该 memory
                console.warn(`Failed to load memory for task ${taskKey}:`, error instanceof Error ? error.message : error);
                // 不抛出错误，允许任务优雅降级
            }
        }

        return memories;
    }

    /**
     * 生成 Markdown 格式的 memory 内容
     * @param content Memory 内容
     * @returns Markdown 字符串
     */
    private generateMemoryMarkdown(content: MemoryContent): string {
        const sections: string[] = [];

        // 标题
        sections.push(`# Task Memory: ${content.taskKey}\n`);

        // 任务信息
        sections.push(`## Task Information
- **Key**: ${content.taskKey}
- **Description**: ${content.description}
- **Executed At**: ${content.executedAt}
- **Status**: ${content.status}\n`);

        // 执行上下文
        sections.push(`## Execution Context
### Available Parameters (from previous tasks)
\`\`\`json
${JSON.stringify(content.context, null, 2)}
\`\`\`\n`);

        // Action 指令
        sections.push(`## Action Instructions
\`\`\`
${content.instruction || content.actionHit}
\`\`\`\n`);

        // Template (如果有)
        if (content.template) {
            sections.push(`## Template
\`\`\`
${content.template}
\`\`\`\n`);
        }

        // 执行结果
        sections.push(`## Execution Result (Validated Data)
\`\`\`json
${JSON.stringify(content.result, null, 2)}
\`\`\`\n`);

        // Validation Schema (如果有)
        if (content.validationSchema) {
            sections.push(`## Validation Schema
\`\`\`json
${JSON.stringify(content.validationSchema, null, 2)}
\`\`\`\n`);
        }

        // 完整 Prompt (折叠显示)
        if (content.prompt) {
            sections.push(`## Full Execution Prompt (Reference)
<details>
<summary>Click to expand</summary>

\`\`\`
${content.prompt}
\`\`\`
</details>\n`);
        }

        return sections.join('\n');
    }

    /**
     * 解析 Markdown 格式的 memory 文件
     * @param markdown Markdown 字符串
     * @param taskKey 任务 key
     * @returns Memory 内容
     */
    private parseMemoryMarkdown(markdown: string, taskKey: string): MemoryContent {
        // 提取 JSON 代码块
        const jsonBlocks = this.extractJsonBlocks(markdown);

        // 解析各个部分
        const context = jsonBlocks[0] || {};
        const result = jsonBlocks[1] || {};
        const validationSchema = jsonBlocks[2] || undefined;

        // 提取基本信息
        const description = this.extractFieldValue(markdown, 'Description') || '';
        const executedAt = this.extractFieldValue(markdown, 'Executed At') || '';
        const status = this.extractFieldValue(markdown, 'Status') || 'unknown';

        // 提取 Action Instructions
        const instruction = this.extractCodeBlock(markdown, '## Action Instructions') || '';
        const actionHit = instruction; // 向后兼容

        // 提取 Template (如果有)
        const template = this.extractCodeBlock(markdown, '## Template') || undefined;

        // 提取 Prompt (如果有)
        const prompt = this.extractFromDetails(markdown) || undefined;

        return {
            taskKey,
            description,
            executedAt,
            status,
            context,
            instruction,
            actionHit,
            template,
            result,
            validationSchema,
            prompt
        };
    }

    /**
     * 提取 Markdown 中的所有 JSON 代码块
     * @param markdown Markdown 字符串
     * @returns JSON 对象数组
     */
    private extractJsonBlocks(markdown: string): any[] {
        const jsonBlocks: any[] = [];
        const regex = /```json\n([\s\S]*?)\n```/g;
        let match;

        while ((match = regex.exec(markdown)) !== null) {
            try {
                const json = JSON.parse(match[1]);
                jsonBlocks.push(json);
            } catch (error) {
                console.warn('Failed to parse JSON block:', error);
            }
        }

        return jsonBlocks;
    }

    /**
     * 提取字段值（如 "**Key**: value"）
     * @param markdown Markdown 字符串
     * @param fieldName 字段名
     * @returns 字段值
     */
    private extractFieldValue(markdown: string, fieldName: string): string | null {
        const regex = new RegExp(`\\*\\*${fieldName}\\*\\*:\\s*(.+)`, 'i');
        const match = markdown.match(regex);
        return match ? match[1].trim() : null;
    }

    /**
     * 提取代码块内容
     * @param markdown Markdown 字符串
     * @param sectionTitle 章节标题
     * @returns 代码块内容
     */
    private extractCodeBlock(markdown: string, sectionTitle: string): string | null {
        const regex = new RegExp(`${sectionTitle}[\\s\\S]*?\`\`\`[\\w]*\\n([\\s\\S]*?)\\n\`\`\``, 'i');
        const match = markdown.match(regex);
        return match ? match[1].trim() : null;
    }

    /**
     * 提取 details 标签中的内容
     * @param markdown Markdown 字符串
     * @returns details 中的内容
     */
    private extractFromDetails(markdown: string): string | null {
        const regex = /<details>[\s\S]*?```\n([\s\S]*?)\n```[\s\S]*?<\/details>/;
        const match = markdown.match(regex);
        return match ? match[1].trim() : null;
    }

    /**
     * 确保 memory 目录存在
     */
    private async ensureDirectoryExists(): Promise<void> {
        try {
            await fs.access(this.memoryDir);
        } catch {
            // 目录不存在，创建它
            await fs.mkdir(this.memoryDir, { recursive: true });
        }
    }

    /**
     * 清理过期的 memory 文件
     */
    private async cleanupExpiredMemories(): Promise<void> {
        try {
            const lifecycleManager = new FileLifecycleManager(this.logger);
            
            // 清理配置: 30天过期，最少保留3个
            await lifecycleManager.cleanup(this.memoryDir, '_', {
                retentionDays: 30,
                minKeepCount: 3
            });
        } catch (error) {
            await this.logger.sdkLog(`Failed to cleanup expired memories: ${error}`);
        }
    }

    /**
     * 获取 memory 目录路径（用于测试）
     */
    getMemoryDir(): string {
        return this.memoryDir;
    }
}

