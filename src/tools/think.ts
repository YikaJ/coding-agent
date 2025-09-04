import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import z from "zod";

interface ThoughtData {
    thought: string;
    thoughtNumber: number;
    totalThoughts: number;
    isRevision?: boolean;
    revisesThought?: number;
    branchFromThought?: number;
    branchId?: string;
    needsMoreThoughts?: boolean;
    nextThoughtNeeded: boolean;
}

class SequentialThinkingServer {
    private thoughtHistory: ThoughtData[] = [];
    private branches: Record<string, ThoughtData[]> = {};
    private disableThoughtLogging: boolean;

    constructor() {
        this.disableThoughtLogging = (process.env.DISABLE_THOUGHT_LOGGING || "").toLowerCase() === "true";
    }

    private validateThoughtData(input: unknown): ThoughtData {
        const data = input as Record<string, unknown>;

        if (!data.thought || typeof data.thought !== 'string') {
            throw new Error('Invalid thought: must be a string');
        }
        if (!data.thoughtNumber || typeof data.thoughtNumber !== 'number') {
            throw new Error('Invalid thoughtNumber: must be a number');
        }
        if (!data.totalThoughts || typeof data.totalThoughts !== 'number') {
            throw new Error('Invalid totalThoughts: must be a number');
        }
        if (typeof data.nextThoughtNeeded !== 'boolean') {
            throw new Error('Invalid nextThoughtNeeded: must be a boolean');
        }

        return {
            thought: data.thought as string,
            thoughtNumber: data.thoughtNumber as number,
            totalThoughts: data.totalThoughts as number,
            nextThoughtNeeded: data.nextThoughtNeeded as boolean,
            isRevision: data.isRevision as boolean | undefined,
            revisesThought: data.revisesThought as number | undefined,
            branchFromThought: data.branchFromThought as number | undefined,
            branchId: data.branchId as string | undefined,
            needsMoreThoughts: data.needsMoreThoughts as boolean | undefined,
        };
    }

    private formatThought(thoughtData: ThoughtData): string {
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

    public processThought(input: unknown): { content: Array<{ type: string; text: string }>; isError?: boolean } {
        try {
            const validatedInput = this.validateThoughtData(input);

            if (validatedInput.thoughtNumber > validatedInput.totalThoughts) {
                validatedInput.totalThoughts = validatedInput.thoughtNumber;
            }

            this.thoughtHistory.push(validatedInput);

            if (validatedInput.branchFromThought && validatedInput.branchId) {
                if (!this.branches[validatedInput.branchId]) {
                    this.branches[validatedInput.branchId] = [];
                }
                this.branches[validatedInput.branchId].push(validatedInput);
            }

            if (!this.disableThoughtLogging) {
                const formattedThought = this.formatThought(validatedInput);
                console.error(formattedThought);
            }

            return {
                content: [{
                    type: "text",
                    text: JSON.stringify({
                        thoughtNumber: validatedInput.thoughtNumber,
                        totalThoughts: validatedInput.totalThoughts,
                        nextThoughtNeeded: validatedInput.nextThoughtNeeded,
                        branches: Object.keys(this.branches),
                        thoughtHistoryLength: this.thoughtHistory.length
                    }, null, 2)
                }]
            };
        } catch (error) {
            return {
                content: [{
                    type: "text",
                    text: JSON.stringify({
                        error: error instanceof Error ? error.message : String(error),
                        status: 'failed'
                    }, null, 2)
                }],
                isError: true
            };
        }
    }
}

const sequentialThinking = new SequentialThinkingServer();

export default (server: McpServer) => {
    server.tool(
        'think_tools',
        `
## 动态与反思性问题解决工具

这是一个用于 **通过思考进行动态和反思性问题解决** 的工具。
它帮助你用一种灵活的思维过程来分析问题，这个过程可以不断调整和演化。
每一个“思考”步骤都可以在理解加深的过程中，**建立在之前的见解上、质疑之前的想法，或者修正之前的认识**。

---

### 使用场景

* 将复杂问题分解成步骤
* 在规划与设计中留出修正的空间
* 分析过程中可能需要纠偏
* 问题的完整范围一开始不清晰
* 需要多步推理才能解决的问题
* 需要在多步骤中保持上下文的任务
* 需要过滤掉无关信息的情况

---

### 核心特性

* 你可以在过程中 **增减总思考步骤（total\_thoughts）**
* 你可以 **质疑或修正之前的思考**
* 即使已经到达“看似结束”的位置，也可以 **继续添加思考**
* 可以表达不确定性，探索替代方案
* 思考步骤不一定要线性递进，可以 **分支或回溯**
* 生成一个 **解决假设（hypothesis）**
* 根据思维链步骤 **验证这个假设**
* 可以重复这一过程，直到满意为止
* 最终提供一个 **正确的答案**

---

### 参数说明

* **thought**：当前的思考步骤，可以包括：

  * 常规分析步骤
  * 修正之前的思考
  * 质疑之前的决策
  * 意识到需要更多分析
  * 改变方法
  * 假设生成
  * 假设验证

* **next\_thought\_needed**：如果还需要更多思考，即使已经接近“结尾”，也设置为 True

* **thought\_number**：当前思考步骤的编号（可以超过最初预估的总数）

* **total\_thoughts**：当前预计需要的思考总数（可上下调整）

* **is\_revision**：布尔值，表示当前思考是否是对之前的修正

* **revises\_thought**：如果 \`is_revision = true\`，则说明修正的是哪一步思考

* **branch\_from\_thought**：如果是分支，说明从哪一步开始分支

* **branch\_id**：当前分支的标识符（如果有的话）

* **needs\_more\_thoughts**：如果已经接近尾声，但意识到还需要更多思考，则设为 True

---

### 使用原则

1. 一开始先给出一个 **初步估计的思考步数**，但要随时准备调整
2. 可以随时 **质疑或修正** 之前的思考
3. 即使已经到达“终点”，也不要犹豫，**可以继续增加思考**
4. 有不确定性时要明确表达
5. 标记出修正之前的思考，或者分支的开始位置
6. 忽略与当前步骤无关的信息
7. 在合适时机生成 **解决假设**
8. 根据思维链步骤来 **验证假设**
9. 重复这一过程，直到对结果满意为止
10. 最终给出一个 **单一的、理想上正确的答案**
11. 只有在真正完成并且答案满意时，才把 **next\_thought\_needed** 设为 false
`
,
        {
            thought: z.string().describe('当前思考步骤'),
            nextThoughtNeeded: z.boolean().describe('是否需要下一步思考'),
            thoughtNumber: z.number().int().min(1).describe('当前思考编号'),
            totalThoughts: z.number().int().min(1).describe('预计总步数'),
            isRevision: z.boolean().optional().describe('是否为修订步骤'),
            revisesThought: z.number().int().min(1).optional().describe('被修订的步骤编号'),
            branchFromThought: z.number().int().min(1).optional().describe('分支起点步骤编号'),
            branchId: z.string().optional().describe('分支标识'),
            needsMoreThoughts: z.boolean().optional().describe('是否需要额外思考')
        },
        async (params): Promise<CallToolResult> => {
            const result = sequentialThinking.processThought(params);
            const text = Array.isArray(result.content) && result.content[0] ? result.content[0].text : '';
            return {
                content: [
                    {
                        type: 'text',
                        text
                    }
                ]
            };
        }
    );
};


