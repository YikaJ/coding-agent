import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import z from "zod";

class SpecWorkflowServer {
    private readonly rules: string;
    private disableSpecLogging: boolean;

    constructor() {
        // 摘要化 _spec.mdc 核心规则，供工具描述与返回使用
        this.rules = `
本工具集用于将功能想法依次转化为：EARS 需求文档（requirements.md）→ 设计文档（design.md）→ 实施任务清单（tasks.md）。
- 统一要求：中文沟通；每步需获得用户明确批准后进入下一步。
- 目录结构：.ssv/specs/{feature_name}/(requirements.md|design.md|tasks.md)
- feature_name 需使用 kebab-case。

阶段说明：
1) 需求收集（EARS）：必须生成/更新 requirements.md。包含简介、用户故事与 EARS 验收标准。支持边界、体验、约束、成功标准。
2) 设计文档：在用户批准需求后生成/更新 design.md。覆盖 Overview、User Flow、Architecture、Components、Data Models、API、Error Handling、Styling 等。
3) 任务清单：在用户批准设计后生成/更新 tasks.md。以可执行的代码任务清单（分级编号复选框）呈现，逐步、可落地且覆盖所有需求与设计点。
`;
        this.disableSpecLogging = (process.env.DISABLE_SPEC_LOGGING || "").toLowerCase() === "true";
    }

    public getRulesSummary(): string {
        return this.rules;
    }

    private isKebabCase(name: string): boolean {
        return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name);
    }

    private formatBox(headerLabel: string, title: string, body: string): string {
        const header = `${headerLabel} ${title}`;
        const width = Math.max(header.length, ...body.split("\n").map(l => l.length)) + 4;
        const border = "─".repeat(width);
        const lines = body.split("\n").map(l => `│ ${l.padEnd(width - 2)} │`).join("\n");
        return `\n┌${border}┐\n│ ${header.padEnd(width - 2)} │\n├${border}┤\n${lines}\n└${border}┘`;
    }

    public validateAndBuildPayload(params: Record<string, unknown>): { payload: Record<string, unknown> } {
        const phase = params.phase as string;
        const featureName = (params.featureName as string) || "";

        if (!phase || !["requirements", "design", "tasks"].includes(phase)) {
            throw new Error("invalid phase: must be one of requirements|design|tasks");
        }
        if (!featureName) {
            const err: any = new Error("featureName is required");
            (err as any).field = "featureName";
            throw err;
        }
        if (!this.isKebabCase(featureName)) {
            const err: any = new Error("featureName must be kebab-case (e.g., user-auth)");
            (err as any).field = "featureName";
            throw err;
        }

        if (phase === "requirements") {
            const initialIdea = (params.initialIdea as string) || "";
            const overwrite = (params.overwrite as boolean) ?? false;
            if (!initialIdea.trim()) {
                const err: any = new Error("initialIdea is required for requirements phase");
                (err as any).field = "initialIdea";
                throw err;
            }
            return {
                payload: {
                    step: "requirements",
                    featureName,
                    targetFile: `.ssv/specs/${featureName}/requirements.md`,
                    overwrite,
                    receivedIdeaPreview: initialIdea.slice(0, 200),
                    rulesSummary: this.getRulesSummary(),
                    nextActionHint: "生成/更新 requirements.md，并征求用户确认是否进入设计阶段"
                }
            };
        }

        if (phase === "design") {
            const requirementsApproved = Boolean(params.requirementsApproved);
            const notes = (params.notes as string) || "";
            return {
                payload: {
                    step: "design",
                    featureName,
                    targetFile: `.ssv/specs/${featureName}/design.md`,
                    requirementsApproved,
                    notesPreview: notes.slice(0, 200),
                    rulesSummary: this.getRulesSummary(),
                    nextActionHint: requirementsApproved
                        ? "生成/更新 design.md，并征求用户确认是否进入实施计划阶段"
                        : "需求未获批，不应进入设计阶段；请先完成需求批准"
                }
            };
        }

        // tasks
        const designApproved = Boolean(params.designApproved);
        const focusArea = (params.focusArea as string) || "";
        return {
            payload: {
                step: "tasks",
                featureName,
                targetFile: `.ssv/specs/${featureName}/tasks.md`,
                designApproved,
                focusArea,
                rulesSummary: this.getRulesSummary(),
                nextActionHint: designApproved
                    ? "生成/更新 tasks.md，并征求用户确认任务清单"
                    : "设计未获批，不应进入任务清单阶段；请先完成设计批准"
            }
        };
    }

    public logPayload(title: string, obj: Record<string, unknown>) {
        if (this.disableSpecLogging) return;
        const body = JSON.stringify(obj, null, 2);
        const box = this.formatBox("📄 Spec", title, body);
        console.error(box);
    }
}

const specServer = new SpecWorkflowServer();

export default (server: McpServer) => {
    server.tool(
        "spec",
        `
统一的 Spec 工作流工具：按 phase 执行 3 个阶段之一（requirements/design/tasks）。
- requirements：生成/更新 requirements.md（需 feature_name、initial_idea，可选 overwrite）
- design：生成/更新 design.md（需 requirements_approved=true，可选 notes）
- tasks：生成/更新 tasks.md（需 design_approved=true，可选 focus_area）
${specServer.getRulesSummary()}
        `,
        {
            phase: z.enum(["requirements", "design", "tasks"]).describe("选择执行阶段"),
            featureName: z.string().describe("kebab-case 的功能名，用于 specs 目录名"),
            initialIdea: z.string().optional().describe("初始功能想法（phase=requirements 时建议提供）"),
            overwrite: z.boolean().optional().describe("是否覆盖已存在的 requirements.md"),
            requirementsApproved: z.boolean().optional().describe("需求是否获批（phase=design 必须 true）"),
            notes: z.string().optional().describe("设计补充说明/调研要点（phase=design 可选）"),
            designApproved: z.boolean().optional().describe("设计是否获批（phase=tasks 必须 true）"),
            focusArea: z.string().optional().describe("任务优先领域（phase=tasks 可选）")
        },
        async (params): Promise<CallToolResult> => {
            try {
                const { payload } = specServer.validateAndBuildPayload(params as Record<string, unknown>);
                specServer.logPayload(String(payload.step), payload);
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(payload, null, 2)
                        }
                    ]
                };
            } catch (error) {
                const errMsg = error instanceof Error ? error.message : String(error);
                const field = (error as any)?.field as string | undefined;
                const failure = {
                    error: errMsg,
                    status: "failed",
                    ...(field ? { field } : {})
                } as Record<string, unknown>;
                if (!specServer["disableSpecLogging"]) {
                    const box = (specServer as any)["formatBox"]?.("❌ Spec Error", "validation", JSON.stringify(failure, null, 2));
                    if (box) console.error(box);
                }
                return {
                    content: [
                        {
                            type: "text",
                            text: JSON.stringify(failure, null, 2)
                        }
                    ],
                    isError: true
                } as unknown as CallToolResult;
            }
        }
    );
};


