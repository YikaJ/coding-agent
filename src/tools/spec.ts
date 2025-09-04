import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import z from "zod";
import { 
    StateManager, 
    BoxLogger, 
    ZodValidator, 
    ZodSchemas,
    StatefulResponseBuilder
} from "./base/index.js";

// Spec工具的Zod Schema - 简洁的声明式验证
const specSchema = z.object({
    phase: ZodSchemas.enumWithMessage(['requirements', 'design', 'tasks'] as const, 'phase'),
    featureName: ZodSchemas.kebabCase(),
    initialIdea: z.string().optional(),
    overwrite: z.boolean().optional(),
    requirementsApproved: z.boolean().optional(),
    notes: z.string().optional(),
    designApproved: z.boolean().optional(),
    focusArea: z.string().optional()
});

type SpecInput = z.infer<typeof specSchema>;

class SpecWorkflowServer {
    private stateManager: StateManager;
    private logger: BoxLogger;
    private validator: ZodValidator<SpecInput>;
    private responseBuilder: StatefulResponseBuilder;
    private readonly rules: string;

    constructor() {
        this.stateManager = new StateManager({ totalSteps: 3 });
        this.logger = new BoxLogger('DISABLE_SPEC_LOGGING');
        this.validator = new ZodValidator(specSchema); // 🎉 只需一行！
        this.responseBuilder = new StatefulResponseBuilder(() => this.stateManager.snapshot());
        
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
    }

    public getRulesSummary(): string {
        return this.rules;
    }

    public validateAndBuildPayload(params: Record<string, unknown>): { payload: Record<string, unknown> } {
        // 输入验证
        const validation = this.validator.validate(params);
        if (!validation.isValid) {
            this.stateManager.markError(validation.error || 'Invalid input');
            throw new Error(validation.error || 'Invalid input');
        }

        const input = validation.data!;
        
        // 更新状态
        this.stateManager.updateContext({ 
            currentPhase: input.phase,
            featureName: input.featureName,
            phase: input.phase,
            processingTime: new Date().toISOString()
        });

        if (input.phase === "requirements") {
            this.stateManager.update({ stepIndex: 1 });
            
            const initialIdea = input.initialIdea || "";
            const overwrite = input.overwrite ?? false;
            if (!initialIdea.trim()) {
                const err: any = new Error("initialIdea is required for requirements phase");
                (err as any).field = "initialIdea";
                throw err;
            }
            
            // 更新上下文
            this.stateManager.updateContext({ 
                initialIdea,
                overwrite
            });
            
            return {
                payload: {
                    ok: true,
                    step: this.stateManager.getState().stepIndex,
                    nextStepNeeded: true,
                    stepName: "requirements",
                    featureName: input.featureName,
                    targetFile: `.ssv/specs/${input.featureName}/requirements.md`,
                    overwrite,
                    nextActionHint: "创建/更新 requirements.md 并征求是否进入设计阶段",
                    execute: {
                        action: "create_or_update",
                        files: [
                            {
                                name: "requirements.md",
                                path: `.ssv/specs/${input.featureName}/requirements.md`
                            }
                        ]
                    },
                    constraints: [
                        "全程中文沟通；不要暴露工作流步骤",
                        "必须在不存在时创建 requirements.md 文件",
                        "必须直接生成初始版本，不要先发问",
                        "requirements.md 必须包含：简介、分层编号需求、每条需求的用户故事与按编号排列的 EARS 验收标准",
                        "初始需求需考虑边界、体验、技术约束、成功标准",
                        "前端项目不需提供任何测试交付物（覆盖后续所有说明）"
                    ],
                    template: `# 需求文档

## 简介

${initialIdea}

## 需求

### 需求 1

**用户故事：** 作为一名[角色]，我希望[功能]，以便[收益]

#### 验收标准

1. 当[事件]发生时，系统应[响应]
2. 如果[前置条件]，则系统应[响应]

### 需求 2

**用户故事：** 作为一名[角色]，我希望[功能]，以便[收益]

#### 验收标准

1. 当[事件]发生时，系统应[响应]
2. 当[事件]且[条件]时，系统应[响应]

### 需求 3

**用户故事：** 作为一名[角色]，我希望[功能]，以便[收益]

#### 验收标准

1. 当[事件]发生时，系统应[响应]
2. 如果[前置条件]，则系统应[响应]
3. 当[异常情况]时，系统应[处理方式]
`,
                    navigation: {
                        onReject: "留在需求阶段并修订 requirements.md",
                        onAccept: "进入设计阶段"
                    },
                    stateSnapshot: this.stateManager.snapshot(),
                    rulesApplied: ["phase:requirements", "output:instructions"]
                }
            };
        }

        if (input.phase === "design") {
            this.stateManager.update({ stepIndex: 2 });
            
            const requirementsApproved = Boolean(input.requirementsApproved);
            const notes = input.notes || "";
            
            // 更新上下文
            this.stateManager.updateContext({ 
                requirementsApproved,
                notes
            });
            
            return {
                payload: {
                    ok: true,
                    step: this.stateManager.getState().stepIndex,
                    nextStepNeeded: true,
                    stepName: "design",
                    featureName: input.featureName,
                    targetFile: `.ssv/specs/${input.featureName}/design.md`,
                    requirementsApproved,
                    nextActionHint: requirementsApproved ? "创建/更新 design.md 并征求是否进入实施阶段" : "需求未获批，勿进入设计阶段",
                    execute: {
                        action: "create_or_update",
                        files: [
                            {
                                name: "design.md",
                                path: `.ssv/specs/${input.featureName}/design.md`
                            }
                        ]
                    },
                    constraints: [
                        "若 design.md 不存在必须创建",
                        "识别并进行必要调研，将结论内联到设计与实施上下文中",
                        "在对话中引用来源并附链接",
                        "设计包含：Overview、UI Structure & User Flow、Architecture、Components and Interfaces、Data Models、API Integration、Error Handling、Styling & Responsiveness",
                        "确保覆盖经过澄清的所有功能需求",
                        "前端项目优先覆盖前端相关章节"
                    ],
                    template: `# 设计文档

## Overview

${input.featureName} 功能的技术设计方案。

## UI Structure & User Flow

(描述主要页面、组件布局、用户操作路径，建议使用 Mermaid 图表)

\`\`\`mermaid
graph TD
    A[用户进入页面] --> B[加载初始数据]
    B --> C[渲染界面组件]
    C --> D[用户交互]
    D --> E[状态更新]
    E --> F[界面响应]
\`\`\`

## Architecture

### 技术选型
- 框架：[具体框架]
- 状态管理：[状态管理方案]
- 样式方案：[CSS/样式框架]

### 模块划分
- 组件层：负责 UI 渲染和用户交互
- 状态层：负责数据管理和业务逻辑
- 服务层：负责 API 调用和数据处理

## Components and Interfaces

### 核心组件
1. **主要组件名称**
   - Props: { prop1: type, prop2: type }
   - Events: onClick, onChange
   - 依赖: 其他组件/服务

### 接口定义
\`\`\`typescript
interface ComponentProps {
  // 定义组件属性
}

interface APIResponse {
  // 定义接口返回
}
\`\`\`

## Data Models

### 主要数据结构
\`\`\`typescript
interface DataModel {
  id: string;
  name: string;
  // 其他字段
}
\`\`\`

### 状态结构
\`\`\`typescript
interface AppState {
  // 全局状态定义
}
\`\`\`

## API Integration

### 接口列表
- GET /api/xxx - 获取数据
- POST /api/xxx - 提交数据

### 请求/响应格式
\`\`\`typescript
// 请求格式
interface Request {
  // 请求参数
}

// 响应格式
interface Response {
  // 响应数据
}
\`\`\`

### 错误处理策略
- 网络错误：重试机制
- 业务错误：用户提示
- 权限错误：跳转登录

## Error Handling

### 常见异常场景
1. **接口调用失败**
   - 处理方式：显示错误提示，提供重试选项
   
2. **数据格式错误**
   - 处理方式：数据校验，降级处理
   
3. **权限不足**
   - 处理方式：跳转登录页面

## Notes

${notes || "无补充说明"}
`,
                    navigation: {
                        onReject: "留在设计阶段并修订 design.md；如发现需求缺口则返回需求阶段",
                        onAccept: "进入实施计划阶段"
                    },
                    stateSnapshot: this.stateManager.snapshot(),
                    rulesApplied: ["phase:design", "output:instructions"]
                }
            };
        }

        // tasks
        this.stateManager.update({ stepIndex: 3 });
        
        const designApproved = Boolean(input.designApproved);
        const focusArea = input.focusArea || "";
        
        // 更新上下文
        this.stateManager.updateContext({ 
            designApproved,
            focusArea
        });
        
        return {
            payload: {
                ok: true,
                step: this.stateManager.getState().stepIndex,
                nextStepNeeded: false,
                stepName: "tasks",
                featureName: input.featureName,
                targetFile: `.ssv/specs/${input.featureName}/tasks.md`,
                designApproved,
                focusArea,
                nextActionHint: designApproved ? "创建/更新 tasks.md 并征求确认" : "设计未获批，勿进入任务阶段",
                execute: {
                    action: "create_or_update",
                    files: [
                        {
                            name: "tasks.md",
                            path: `.ssv/specs/${input.featureName}/tasks.md`
                        }
                    ]
                },
                constraints: [
                    "若 tasks.md 不存在必须创建；如用户反馈需要改设计或补需求需回退",
                    "将功能设计转化为面向代码生成 LLM 的逐步提示，逐步推进并避免复杂度骤增",
                    "仅包含编写或修改代码的任务；前端任务不得包含测试/部署等非编码活动",
                    "采用编号复选框列表，层级<=2，子任务小数编号（如 1.1、1.2）",
                    "每项任务需引用需求文档的具体细粒度子需求",
                    "确保每一步在前一步基础上递进，并覆盖设计中所有可实现内容",
                    "发现缺口需主动返回前置步骤（需求或设计）"
                ],
                template: `# 实施计划

## 前端开发任务

- [ ] 1. 基础结构搭建
  - 创建必要的目录结构与初始化代码
  - 设置开发环境和构建配置
  - _需求来源: 基础架构_

- [ ] 2. 组件与UI实现
  - [ ] 2.1 创建基础UI组件库
    - 编写可复用的基础组件（Button、Input、Modal等）
    - 实现组件的样式和交互逻辑
    - _需求来源: 需求 1.1, 2.1_
  
  - [ ] 2.2 实现页面级组件
    - 编写主要页面组件和布局
    - 实现页面间的路由和导航
    - _需求来源: 需求 1.2, 2.2_
  
  - [ ] 2.3 实现表单和交互组件
    - 编写表单组件和数据录入界面
    - 实现用户交互和反馈机制
    - _需求来源: 需求 2.3, 3.1_

- [ ] 3. 状态管理与数据流
  - [ ] 3.1 实现全局状态管理
    - 设置状态管理方案（Redux/Zustand/Context等）
    - 定义全局状态结构和更新逻辑
    - _需求来源: 需求 1.3, 2.4_
  
  - [ ] 3.2 实现数据获取和缓存
    - 编写API调用封装和错误处理
    - 实现数据缓存和同步机制
    - _需求来源: 需求 2.5, 3.2_

- [ ] 4. 样式与响应式设计
  - 实现样式系统和主题配置
  - 确保移动端和桌面端的响应式适配
  - _需求来源: 需求 1.4, 3.3_

- [ ] 5. 错误处理与用户体验
  - 实现全局错误边界和异常处理
  - 添加加载状态和用户反馈提示
  - _需求来源: 需求 2.6, 3.4_

- [ ] 6. 性能优化和代码优化
  - 实现代码分割和懒加载
  - 优化渲染性能和内存使用
  - _需求来源: 需求 3.5_

> 优先领域: ${focusArea || "未指定"}
> 注意: 所有任务都应该是可执行的代码实现任务，不包含测试、部署或其他非编码活动
`,
                navigation: {
                    onReject: "留在任务阶段并修订 tasks.md；如需要则回退到设计或需求阶段",
                    onAccept: "流程结束，提示用户可在 tasks.md 中开始执行任务"
                },
                stateSnapshot: this.stateManager.snapshot(),
                rulesApplied: ["phase:tasks", "output:instructions"]
            }
        };
    }

    public logPayload(title: string, obj: Record<string, unknown>) {
        this.logger.log(title, obj);
    }

}

const specServer = new SpecWorkflowServer();

export default (server: McpServer) => {
    server.tool(
        "spec",
        `
Spec 工作流控制工具：仅控制流程状态，不直接生成文件。返回阶段指令供 Agent 执行。
- requirements：返回创建 requirements.md 的指令和模板
- design：返回创建 design.md 的指令和模板  
- tasks：返回创建 tasks.md 的指令和模板
注意：此工具只返回执行指令，Agent 需根据返回的 payload 自行创建文件。
${specServer.getRulesSummary()}
        `,
        {
            phase: z.enum(["requirements", "design", "tasks"]).describe("选择执行阶段"),
            featureName: z.string().describe("kebab-case 的功能名，用于 specs 目录名"),
            initialIdea: z
                .string()
                .optional()
                .describe("phase=requirements 必填，其它阶段忽略；将直接用于初版 requirements 内容"),
            overwrite: z
                .boolean()
                .optional()
                .describe("仅对 requirements.md 生效；默认 false；当文件已存在且为 false 时跳过写入"),
            requirementsApproved: z
                .boolean()
                .optional()
                .describe("phase=design 必填且必须为 true；否则返回失败并给出提示"),
            notes: z
                .string()
                .optional()
                .describe("phase=design 可选；补充设计与调研要点，便于生成更完整的设计文档"),
            designApproved: z
                .boolean()
                .optional()
                .describe("phase=tasks 必填且必须为 true；否则返回失败并给出提示"),
            focusArea: z
                .string()
                .optional()
                .describe("phase=tasks 可选；用于优先任务领域标签（如 UI、状态管理、API 等）")
        },
        async (params): Promise<CallToolResult> => {
            try {
                const { payload } = specServer.validateAndBuildPayload(params as Record<string, unknown>);
                specServer.logPayload(String(payload.stepName || payload.step), payload);
                
                // 标记完成状态
                (specServer as any).stateManager.markCompleted();
                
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
                
                // 更新错误状态
                (specServer as any).stateManager.markError(errMsg);
                
                const failure = {
                    ok: false,
                    error: errMsg,
                    status: "failed",
                    stateSnapshot: (specServer as any).stateManager.snapshot(),
                    ...(field ? { field } : {})
                } as Record<string, unknown>;
                
                (specServer as any).logger.error("Spec Error", failure);
                
                return (specServer as any).responseBuilder.buildErrorResponse(errMsg, failure);
            }
        }
    );
};


