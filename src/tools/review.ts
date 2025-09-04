import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import z from "zod";
import { 
    StateManager, 
    ConsoleLogger, 
    ZodValidator, 
    ZodSchemas,
    StatefulResponseBuilder
} from "./base/index.js";

type AnalyzeCandidate = {
    id: string;
    title: string;
    reason: string;
    location: string;
    suggestedEvent: string;
    suggestedParams: Record<string, string>;
};

// Review工具的Zod Schema - 简洁的声明式验证
const reviewSchema = z.object({
    mode: ZodSchemas.enumWithMessage(['analyze', 'generate'] as const, 'mode'),
    fileContent: z.string().optional(),
    pageName: z.string().optional(),
    selectedPoints: z.union([z.string(), z.array(z.any())]).optional()
}).refine((data) => {
    if (data.mode === 'analyze' && !data.fileContent) {
        throw new Error('analyze 模式需要 fileContent 参数');
    }
    if (data.mode === 'generate' && !data.selectedPoints) {
        throw new Error('generate 模式需要 selectedPoints 参数');
    }
    return true;
}, {
    message: "模式验证失败"
});

type ReviewInput = z.infer<typeof reviewSchema>;

class BizLogReviewTool {
    private stateManager: StateManager;
    private logger: ConsoleLogger;
    private validator: ZodValidator<ReviewInput>;
    private responseBuilder: StatefulResponseBuilder;

    constructor() {
        this.stateManager = new StateManager({ totalSteps: 2 });
        this.logger = new ConsoleLogger('DISABLE_REVIEW_LOGGING');
        this.validator = new ZodValidator(reviewSchema); // 🎉 只需一行！
        this.responseBuilder = new StatefulResponseBuilder(() => this.stateManager.snapshot());
    }

    private analyzeContent(fileContent: string, pageName?: string): AnalyzeCandidate[] {
        const candidates: AnalyzeCandidate[] = [];

        const push = (c: AnalyzeCandidate) => {
            candidates.push(c);
        };

        const lines = fileContent.split(/\n/);
        const mkLoc = (idx: number) => `L${idx + 1}`;
        const safePage = pageName || "UnknownPage";

        // 1) 交互事件
        const eventPatterns = [
            { regex: /onClick\s*=|@click=|addEventListener\(\s*["']click["']/, event: "click" },
            { regex: /onChange\s*=|@change=|addEventListener\(\s*["']change["']/, event: "change" },
            { regex: /submit\s*\(/, event: "submit" },
            { regex: /onSubmit\s*=|@submit=/, event: "submit" },
        ];
        lines.forEach((line, i) => {
            eventPatterns.forEach(p => {
                if (p.regex.test(line)) {
                    const id = `evt_${p.event}_${i + 1}`;
                    push({
                        id,
                        title: `用户${p.event}事件`,
                        reason: `检测到与 ${p.event} 相关的事件处理`,
                        location: mkLoc(i),
                        suggestedEvent: `${safePage}.${p.event}`,
                        suggestedParams: {
                            userId: "<userId>",
                            page: safePage,
                            action: p.event,
                            ts: "Date.now()",
                            extra: "{}"
                        }
                    });
                }
            });
        });

        // 2) 路由/跳转
        const navPatterns = [
            { regex: /wx\.(navigateTo|redirectTo|switchTab|reLaunch)\s*\(/, event: "navigate" },
            { regex: /router\.(push|replace)\s*\(/, event: "navigate" },
            { regex: /navigate\s*\(/, event: "navigate" }
        ];
        lines.forEach((line, i) => {
            navPatterns.forEach(p => {
                if (p.regex.test(line)) {
                    const id = `nav_${i + 1}`;
                    push({
                        id,
                        title: "页面跳转",
                        reason: "检测到路由/页面跳转调用",
                        location: mkLoc(i),
                        suggestedEvent: `${safePage}.navigate`,
                        suggestedParams: {
                            userId: "<userId>",
                            page: safePage,
                            action: "navigate",
                            ts: "Date.now()",
                            extra: "{ to: <path> }"
                        }
                    });
                }
            });
        });

        // 3) API 调用
        const apiPatterns = [
            /\b(fetch|axios|request|wx\.request)\s*\(/,
        ];
        lines.forEach((line, i) => {
            if (apiPatterns.some(r => r.test(line))) {
                const id = `api_${i + 1}`;
                push({
                    id,
                    title: "业务接口调用",
                    reason: "检测到网络请求，建议记录关键操作与响应结果",
                    location: mkLoc(i),
                    suggestedEvent: `${safePage}.api_call`,
                    suggestedParams: {
                        userId: "<userId>",
                        page: safePage,
                        action: "api_call",
                        ts: "Date.now()",
                        extra: "{ api: <name>, status: <code> }"
                    }
                });
            }
        });

        // 4) 异常/错误
        const errPatterns = [/console\.(error|warn)\s*\(/, /catch\s*\(/, /try\s*\{/];
        lines.forEach((line, i) => {
            if (errPatterns.some(r => r.test(line))) {
                const id = `err_${i + 1}`;
                push({
                    id,
                    title: "异常处理",
                    reason: "检测到异常相关代码，建议记录错误码与上下文",
                    location: mkLoc(i),
                    suggestedEvent: `${safePage}.error`,
                    suggestedParams: {
                        userId: "<userId>",
                        page: safePage,
                        action: "error",
                        ts: "Date.now()",
                        extra: "{ message: <msg> }"
                    }
                });
            }
        });

        // 去重（同一行多模式匹配）
        const uniq = new Map<string, AnalyzeCandidate>();
        for (const c of candidates) {
            const key = `${c.location}:${c.suggestedEvent}`;
            if (!uniq.has(key)) uniq.set(key, c);
        }
        return Array.from(uniq.values());
    }


    public handle(params: any): CallToolResult {
        try {
            // 输入验证
            const validation = this.validator.validate(params);
            if (!validation.isValid) {
                this.stateManager.markError(validation.error || 'Invalid input');
                throw new Error(validation.error || 'Invalid input');
            }

            const input = validation.data!;
            this.stateManager.updateContext({ currentMode: input.mode });
            this.stateManager.update({ stepIndex: 1 });

            if (input.mode === "analyze") {
                const fileContent = input.fileContent!;
                const pageName = input.pageName;
                
                // 更新上下文
                this.stateManager.updateContext({ 
                    fileContent, 
                    pageName,
                    analysisTime: new Date().toISOString()
                });

                const items = this.analyzeContent(fileContent, pageName);
                const payload = {
                    ok: true,
                    step: this.stateManager.getState().stepIndex,
                    nextStepNeeded: true,
                    data: { candidates: items },
                    rulesApplied: ["mode:analyze", "output:json"]
                };
                
                return this.responseBuilder.buildSuccessResponse(payload);
            }

            // generate 模式
            this.stateManager.nextStep();
            
            let selected: Array<any> = [];
            const raw = input.selectedPoints;
            if (typeof raw === "string") {
                try {
                    const parsed = JSON.parse(raw);
                    if (!Array.isArray(parsed)) {
                        throw new Error("selectedPoints 必须为 JSON 数组字符串");
                    }
                    selected = parsed;
                } catch (e) {
                    throw new Error("selectedPoints 需为有效的 JSON 数组字符串");
                }
            } else if (Array.isArray(raw)) {
                selected = raw;
            }
            if (!Array.isArray(selected) || selected.length === 0) {
                throw new Error("generate 模式需要 selectedPoints（JSON 数组字符串）");
            }
            
            const pageName = input.pageName || "UnknownPage";
            
            // 更新上下文
            this.stateManager.updateContext({ 
                selectedPoints: selected,
                pageName,
                generationTime: new Date().toISOString()
            });

            const modifications = selected.map((p, idx) => {
                const event = p.suggestedEvent || `${pageName}.${p.action || "event"}`;
                const suggestedParams = (p.suggestedParams || {}) as Record<string, string>;
                return {
                    id: p.id || `gen_${idx + 1}`,
                    location: p.location || "",
                    event,
                    insertInstruction: {
                        position: "after_line",
                        targetLine: p.location || "",
                        template: "Anim.$logger.reportLog",
                        params: {
                            event,
                            userId: suggestedParams.userId || "<userId>", 
                            page: pageName,
                            action: (suggestedParams.action as string) || p.action || "action",
                            ts: (suggestedParams.ts as string) || "Date.now()",
                            extra: (suggestedParams.extra as string) || "{}"
                        }
                    }
                };
            });

            const payload = {
                ok: true,
                step: this.stateManager.getState().stepIndex,
                nextStepNeeded: false,
                data: { modifications },
                execute: {
                    action: "insert_code",
                    instructions: modifications.map(m => m.insertInstruction)
                },
                template: `Anim.$logger.reportLog({
  event: "<event_name>",
  userId: <userId>,
  page: "<page_name>", 
  action: "<action_type>",
  ts: Date.now(),
  extra: {}
});`,
                nextActionHint: "请根据 execute 指令在指定位置插入日志代码",
                constraints: [
                    "工具只返回修改指令，不直接修改代码文件",
                    "Agent 需要根据 insertInstruction 自行在代码中插入日志调用",
                    "保持原有代码结构和格式不变",
                    "确保日志代码语法正确且不影响原有逻辑"
                ],
                rulesApplied: ["mode:generate", "format:instructions"]
            };
            
            this.stateManager.markCompleted();
            return this.responseBuilder.buildSuccessResponse(payload);
            
        } catch (error) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            this.stateManager.markError(errorMsg);
            return this.responseBuilder.buildErrorResponse(errorMsg);
        }
    }
}

const bizlog = new BizLogReviewTool();

export default (server: McpServer) => {
    server.tool(
        "log_point_review",
        `
业务日志点流程控制工具：仅控制分析和指令生成流程，不直接修改代码。
- analyze 模式：分析代码文件，返回日志候选点
- generate 模式：返回代码修改指令和模板，供 Agent 执行
注意：此工具只返回分析结果和修改指令，Agent 需根据返回信息自行修改代码文件。
        `,
        {
            mode: z.enum(["analyze", "generate"]).describe('模式：analyze 或 generate'),
            fileContent: z.string().optional().describe('analyze 必填：文件内容'),
            pageName: z.string().optional().describe('页面名字符串'),
            selectedPoints: z.string().optional().describe('generate 必填：JSON 数组字符串')
        },
        async (params): Promise<CallToolResult> => {
            const result = bizlog.handle(params);
            const candidate = (result as any)?.content?.[0];
            const text: string = typeof candidate?.text === "string" ? candidate.text : String(candidate?.text ?? "");
            return { content: [{ type: "text", text }] };
        }
    );
};


