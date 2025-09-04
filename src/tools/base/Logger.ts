/**
 * 日志接口
 */
export interface ILogger {
    log(title: string, data?: any): void;
    error(title: string, data?: any): void;
    formatBox?(title: string, content: string): string;
}

/**
 * 控制台日志实现
 */
export class ConsoleLogger implements ILogger {
    private disabled: boolean;

    constructor(envKey?: string) {
        this.disabled = envKey ? 
            (process.env[envKey] || "").toLowerCase() === "true" : 
            false;
    }

    public log(title: string, data?: any): void {
        if (this.disabled) return;
        console.error(`[${title}]`, data || "");
    }

    public error(title: string, data?: any): void {
        if (this.disabled) return;
        console.error(`[ERROR ${title}]`, data || "");
    }
}

/**
 * 格式化盒子日志实现
 */
export class BoxLogger extends ConsoleLogger {
    
    public formatBox(headerLabel: string, title: string, body: string): string {
        const header = `${headerLabel} ${title}`;
        const width = Math.max(header.length, ...body.split("\n").map(l => l.length)) + 4;
        const border = "─".repeat(width);
        const lines = body.split("\n").map(l => `│ ${l.padEnd(width - 2)} │`).join("\n");
        return `\n┌${border}┐\n│ ${header.padEnd(width - 2)} │\n├${border}┤\n${lines}\n└${border}┘`;
    }

    public log(title: string, data?: any): void {
        if (data && typeof data === 'object') {
            const body = JSON.stringify(data, null, 2);
            const box = this.formatBox("📄", title, body);
            console.error(box);
        } else {
            super.log(title, data);
        }
    }
}

/**
 * 思考格式化日志实现
 */
export class ThoughtLogger extends ConsoleLogger {
    
    public formatThought(thoughtData: {
        thoughtNumber: number;
        totalThoughts: number;
        thought: string;
        isRevision?: boolean;
        revisesThought?: number;
        branchFromThought?: number;
        branchId?: string;
    }): string {
        const { thoughtNumber, totalThoughts, thought, isRevision, revisesThought, branchFromThought, branchId } = thoughtData;

        let prefix = '';
        let context = '';

        if (isRevision) {
            prefix = '🔄 Revision';
            context = ` (revising thought ${revisesThought})`;
        } else if (branchFromThought) {
            prefix = '🌿 Branch';
            context = ` (from thought ${branchFromThought}, ID: ${branchId})`;
        } else {
            prefix = '💭 Thought';
            context = '';
        }

        const header = `${prefix} ${thoughtNumber}/${totalThoughts}${context}`;
        const borderLen = Math.max(header.length, thought.length) + 4;
        const border = '─'.repeat(borderLen);
        const paddedThought = thought.padEnd(borderLen - 2);

        return `\n┌${border}┐\n│ ${header} │\n├${border}┤\n│ ${paddedThought} │\n└${border}┘`;
    }

    public logThought(thoughtData: any): void {
        if (!this.disabled) {
            const formattedThought = this.formatThought(thoughtData);
            console.error(formattedThought);
        }
    }

    private get disabled(): boolean {
        return (this as any)["disabled"];
    }
}
