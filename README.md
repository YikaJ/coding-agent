## MCP 编排/契约层模式（Workflow Orchestration as a Tool）

本项目探索一种“非常规”的 MCP 使用方式：

- 不直接用 MCP 去“执行”具体编程任务；
- 而是把 MCP 作为“编排/契约层（Orchestration & Contract Layer）”，对大模型的工作流程进行分阶段约束与驱动。

核心思想：通过一个统一的 MCP 工具输出“行动指令 + 阶段产出契约 + 模板提示”，让上层智能体（或同一个模型的下一轮）在强约束下完成任务；必要时引入显式“审批”停顿，形成可控、可观察、可复用的工作流。


### 为什么需要这种模式

- **可控性**：用 JSON Schema（由 zod 转换）约束每一步的输入/输出，降低模型跑偏。
- **可编排**：多步骤任务（如“先分析页面→再注入 SDK”）通过单工具内的任务表来组织，语义清晰。
- **可复用**：将“角色/目标/约束/步骤/模板”沉淀为可移植的系统描述，无侵入地复用到不同项目。
- **可审计**：每一步都能返回“行动提示、期望产出、是否需要审批”等信息，便于观测与回溯。


### 核心构件

- `CodingAgent`：构建工具描述、参数 Schema、以及按步骤返回“行动指令与产出契约”。
  - `setRole/setGoal/setDesc/setConstraints`：定义系统角色与目标语境。
  - `setTaskList`：定义步骤化任务清单（每项含 `key/desc/actionHit/template/needApprove/expected`）。
  - `buildDesc()`：产出用于注册 MCP 工具的“长描述”，引导模型如何按步骤执行。
  - `buildParams()`：汇总生成 zod 参数 Schema（含 `action`、`task`、以及各任务 `inputParams`）。
  - `execute(input)`：基于 `action=execute_task`，返回当前任务的执行提示（`actionHit`）、期望产出 Schema（`expected`，JSON Schema）、可选模板（`template`）、是否需审批（`needApprove`）。

- `demo` 工具（`src/tools/demo.ts`）：
  - 注册名为 `coding_agent_demo` 的 MCP 工具，将上述编排思想具体化为两个步骤：
    1) `analyze_page`：分析页面结构，输出“重要业务逻辑关键点清单”。
    2) `inject_report_sdk`：基于清单注入埋点上报代码（提供模板）。


### 术语与字段约定

- **actionHit**：对当前任务的“行动指令”。模型读到后就知道：这一阶段应该具体做什么。
- **expected**：对“本阶段产出”的 JSON Schema 约束（通常由 zod 定义再转换）。下一阶段将以此为输入依据。
- **template**：可选模板代码，给模型一个实现形态参考（例如埋点调用样例）。
- **needApprove**：是否需要在本阶段结果产出后“停下来等待人工/系统确认”。
- 字段命名约定：文档中避免出现直接暴露业务语义的字段（如 `orderId`/`userBalance`）；优先使用通用占位字段（如 `targets`/`items`），由“映射层”在运行时将通用字段映射为实际业务字段，降低泄漏与理解门槛。


### 最小可用示例

注册工具（简化说明，见 `src/tools/demo.ts`）：

```ts
server.tool(
  agent.name,                  // coding_agent_demo
  agent.buildDesc(),           // 工具描述：角色/目标/约束/步骤
  agent.buildParams(),         // 工具参数：action、task、以及任务自定义参数
  async (input) => ({
    content: [{ type: 'text', text: agent.execute(input) }]
  })
);
```

定义步骤：

```ts
agent.setTaskList([
  {
    key: 'analyze_page',
    desc: '先分析页面结构，并找到重要的业务逻辑关键点',
    actionHit: '请开始读取页面内容并分析页面结构，找到重要的业务逻辑关键点，并输出下一个阶段所需要的参数。',
    needApprove: true,
    expected: z.object({
      targets: z.array(z.object({
        desc: z.string(),
        line: z.number(),
      }))
    })
  },
  {
    key: 'inject_report_sdk',
    desc: '根据 analyze_page 输出，注入 SDK 上报代码',
    actionHit: '请根据 analyze_page 阶段输出的重要业务逻辑关键点，开始注入 SDK 上报代码',
    template: `submit() {\n  Anim.$logger.reportLog('submit', businessParams)\n}`
  }
]);
```

运行时，调用方传入：

```json
{
  "action": "execute_task",
  "task": "analyze_page"
}
```

工具返回（示意）：

```json
{
  "taskKey": "analyze_page",
  "desc": "先分析页面结构，并找到重要的业务逻辑关键点",
  "actionHit": "请开始读取页面内容并分析页面结构...",
  "template": null,
  "needApprove": true,
  "expected": { "type": "object", "properties": { "targets": { "type": "array", ... } } }
}
```


### 推荐使用方式（面向上层智能体）

1. 调用 `execute_task` 获取当前步骤的 `actionHit`、`expected`、`template`、`needApprove`。
2. 根据 `actionHit` 行动，产出满足 `expected` 的结构化结果。
3. 若 `needApprove = true`，暂停流程，等待人工或者系统确认。
4. 调用 `validate_submit_result` 提交产出进行校验，系统基于任务的 `expected` 做 zod 校验：
   - 通过：返回 `{ ok: true }`，可选写入“上下文增强”记忆；
   - 不通过：返回 `{ ok: false, errors: [{ path, message }] }`，据此修正后重试。
5. 将产出作为下一步骤的输入继续执行，直至完成全部任务。
6. 全部任务结束后，调用一次 `get_status`，一次性汇总所有任务状态与最近事件，作为终态快照。


### 设计注意事项与演进方向

- 输入校验：`validateInput` 可实施 zod 真实校验（当前示例返回 true）。
- 状态管理：可使用 `TaskState` 追踪 PENDING/RUNNING/COMPLETED/FAILED，增强可观测性。
- 命名一致性：统一 `execute(input)` 所需的 `task` 字段；避免与 `currentTask` 混用。
- 模板多样化：支持多语言/多框架模板，或按上下文动态拼装模板。
- 人机协同：`needApprove` 可接入外部审批流/评论系统，实现真正的“停—批—走”。


### API：validate_submit_result（提交并校验任务产出）

- **输入**：
  - `action = validate_submit_result`
  - `task?: string` 指定任务 key，未传默认取第一个任务
  - `result: unknown` 任务实际产出
- **行为**：
  - 查找对应任务的 `expected`（zod）并执行 `safeParse(result)`
- **返回**：
  - 成功：`{ ok: true }`
  - 失败：`{ ok: false, errors: [{ path, message }] }`


### 功能列表

- 输入/输出校验闭环：通过 `validate_submit_result` + zod `safeParse` 校验提交产出，返回 `{ ok: true }` 或 `{ ok: false, errors: [...] }`；Guidelines 要求失败据结构化错误修正后重提。
- 轻量可观测性（内存）：记录任务状态与事件；提供 `get_status` 一次性返回所有任务 `{ tasks: [{ taskKey, state, startedAt, updatedAt, attempt }], recentEvents }`（仅在全部任务结束后调用一次）。

### 现阶段不足（面向“辅助 AI 更准确/更一致写代码”）

- **任务状态与可观测性不足**：`TaskState` 未串联日志/事件，使上层智能体难以依据状态做自适应重试或回滚。
- **上下文对齐机制欠缺**：没有统一的“上下文摘要/约束快照”，导致长链条任务中模型可能遗忘关键约束。
- **模板与风格约束不够细粒度**：仅提供片段模板，缺少跨文件、一致的代码风格与架构约束（命名、错误处理、注释规范等）。
- **差错引导与回滚策略缺失**：当生成代码不满足预期时，缺乏自动化的“诊断→修正→最小回滚/补丁”流程指引。
- **验收标准未显式化**：缺少“阶段完成定义（DoD）”与“验收测试/脚本”约束，难以形成可重复的一致性。


### 提升准确性/一致性的实现策略

- **Schema 驱动的强校验**：
  - 在 `execute_task` 前后启用 zod 校验；
  - 对任务产出（如 `targets`）进行自动验证，返回结构化错误，指示模型修正。

- **标准化的代码风格契约**：
  - 在 `Constraints` 增补代码风格契约：命名规则、错误处理、控制流、注释与格式化；
  - 将风格契约转化为“代码生成时的检查单”（Checklists），并在每一步输出中回显。

- **上下文快照与对齐**：
  - 为每一步产出生成“上下文摘要”（核心约束、接口形状、重要决定），作为下一步的必读输入；
  - 对长链条任务定期合成“约束快照”，防遗忘、防漂移。

- **任务状态与策略联动**：
  - `TaskState` 联动日志/事件（开始/成功/失败/重试）；
  - 失败时输出“可操作诊断 + 下一步建议”（如：缩小修改范围、参考模板、执行最小修复）。

- **模板升级为“蓝图”**：
  - 从片段模板升级为“多文件蓝图”：包含文件结构、导入依赖、接口约定、类型定义；
  - 允许模板携带“占位符+约束”，由模型在生成时填充并通过 Schema 校验。

- **显式验收与 DoD**：
  - 为每个任务定义 DoD（示例：通过 linter，无新增警告；补充单测；示例运行通过）；
  - 返回可执行的“验证步骤”与“失败修复指引”。

- **可观测与反馈回路**：
  - 在 `actionHit` 后附带“自检问题清单”（如：依赖是否导入？类型是否完整？错误路径是否处理？）；
  - 将“自检失败项”结构化返回，进入下一轮修正。

### 目录位置

- 工具装配示例：`src/tools/demo.ts`
- 编排器：`src/agents/CodingAgent.ts`
- 其他工具与基类：`src/tools`、`src/tools/base`


### TODOLIST（Roadmap）

- ActionType：新增“上下文增强（context_enhance）”能力
  - 目标：把各阶段的关键决策、约束、接口形状、依赖关系等信息，摘要化写入 MCP 运行时实例（内存态或可选持久化层）。
  - 行为：
    - 接收“原始上下文”与“摘要策略”（例如：保留关键字段/接口、抛弃冗余实现细节）；
    - 生成“上下文快照（context snapshot）”并缓存；
    - 在后续步骤上下文缺失或模糊时，提供 API 以检索合并这些快照，恢复清晰语境。
  - 接口：
    - `action = context_enhance`；
    - 输入：`contextChunk`、`summarizePolicy`、`scopeTag`（如：taskKey/feature）；
    - 输出：`snapshotId`、`snapshotSummary`、`mergeHints`。

- 记忆能力（runtime memory）
  - 在 `CodingAgent` 内部增加“上下文持久化/检索”接口（内存实现优先，预留可插拔持久化，如文件/kv/db）。
  - 提供：`saveSnapshot`、`getSnapshotsByScope`、`mergeSnapshots`、`clearScope`。

- 外部知识库连接
  - 适配常见源（代码搜索、API 文档、wiki、向量库）；
  - 在 `Constraints` 或任务项上允许声明“知识依赖”，运行时自动检索并合并到上下文快照；
  - 引入“引用追踪”与“新鲜度策略”（时间戳/版本），避免过期知识污染生成。

- 验收与一致性
  - 为 context_enhance 增补 DoD：快照可复原关键约束；合并后不丢失接口字段；
  - 为外部知识库引入“最小可信上下文”（MTC）：仅当满足引用数量/相似度阈值时才注入。

### 许可

本仓库以项目所有者的许可为准。


